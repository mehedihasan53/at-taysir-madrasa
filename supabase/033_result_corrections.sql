-- Confirm project and a recoverable backup before running. Requires migrations through 032.
begin;
set local lock_timeout='5s';
do $preflight$
begin
 if to_regprocedure('public.assert_madrasa_student_admin(text)') is null
    or to_regprocedure('public.save_madrasa_marks(text,uuid,uuid,integer,jsonb)') is null
    or to_regprocedure('public.manage_madrasa_results(text,text,jsonb)') is null
    or to_regprocedure('public.create_madrasa_original_exam(text,uuid,text)') is null
    or to_regclass('madrasa_private.student_numbers') is null
    or not exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.students'::regclass
      and tgname='assign_madrasa_student_number' and tgenabled in ('O','A'))
 then raise exception 'Missing examination or student ID migrations through 032';end if;
 perform m.enrollment_id,m.exam_subject_id,m.class_id,m.score,m.absent,m.entered_by,m.status,m.updated_at,
         e.revision,e.status,s.maximum_marks,r.enrollment_id,r.class_id
 from public.marks m,public.exams e,public.exam_subjects s,public.exam_roster r where false;
 perform actor_uid,action,target from public.audit_logs where false;
end
$preflight$;
create table if not exists public.mark_corrections (
 id uuid primary key default gen_random_uuid(),
 exam_id uuid not null references public.exams(id),
 enrollment_id uuid not null references public.enrollments(id),
 exam_subject_id uuid not null references public.exam_subjects(id),
 revision integer not null, actor_uid text not null references public.users(firebase_uid),
 reason text not null, previous jsonb not null, replacement jsonb not null,
 created_at timestamptz not null default now(), unique(exam_id,revision)
);
alter table public.mark_corrections enable row level security;
revoke all on public.mark_corrections from public,anon,authenticated,service_role;
grant select,insert on public.mark_corrections to service_role;

create or replace function public.correct_published_mark(p_actor text,p_exam uuid,p_class uuid,p_revision integer,p_cell jsonb,p_reason text)
returns integer language plpgsql security invoker set search_path='' as $$
declare m public.marks%rowtype; n integer; sc numeric:=(p_cell->>'score')::numeric; ab boolean:=(p_cell->>'absent')::boolean;
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if length(trim(coalesce(p_reason,''))) not between 3 and 300 or ab is null then
  raise exception 'Invalid correction' using errcode='23514';
 end if;
 select revision into n from public.exams where id=p_exam and status='published' for update;
 if not found or n is distinct from p_revision then raise exception 'Stale exam' using errcode='40001'; end if;
 select a.* into m from public.marks a
 join public.exam_subjects s on s.id=a.exam_subject_id and s.exam_id=p_exam and s.class_id=p_class
 join public.exam_roster r on r.exam_id=p_exam and r.class_id=p_class and r.enrollment_id=a.enrollment_id
 where a.status='active' and a.class_id=p_class and a.enrollment_id=(p_cell->>'enrollment_id')::uuid
 and a.exam_subject_id=(p_cell->>'exam_subject_id')::uuid
 and ((ab and sc is null) or (not ab and sc between 0 and s.maximum_marks and sc=round(sc,2))) for update of a;
 if not found or (m.score,m.absent) is not distinct from (sc,ab) then raise exception 'Invalid correction' using errcode='23514';end if;
 insert into public.mark_corrections(exam_id,enrollment_id,exam_subject_id,revision,actor_uid,reason,previous,replacement)
 values(p_exam,m.enrollment_id,m.exam_subject_id,n+1,p_actor,trim(p_reason),
 jsonb_build_object('score',m.score,'absent',m.absent,'actor',m.entered_by,'updated_at',m.updated_at),
 jsonb_build_object('score',sc,'absent',ab));
 update public.marks set score=sc,absent=ab,entered_by=p_actor,updated_at=clock_timestamp()
 where enrollment_id=m.enrollment_id and exam_subject_id=m.exam_subject_id;
 update public.exams set revision=n+1 where id=p_exam;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'published_mark_corrected',p_exam::text);
 return n+1;
end $$;
revoke all on function public.correct_published_mark(text,uuid,uuid,integer,jsonb,text) from public,anon,authenticated;
grant execute on function public.correct_published_mark(text,uuid,uuid,integer,jsonb,text) to service_role;
commit;
