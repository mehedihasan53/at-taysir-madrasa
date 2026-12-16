-- Compatible with original-template exams from 023, including installations before 035.
-- The transaction adds missing class mappings only. Existing snapshots are immutable.
begin;
set local lock_timeout = '5s';

do $backfill$
declare ex record;
begin
 for ex in select e.id,e.academic_year_id from public.exams e
 join public.grade_scales g on g.id=e.grade_scale_id
 join public.academic_years y on y.id=e.academic_year_id
 where e.status='active' and y.status='active' and g.name='At-Taysir Original GPA' and g.version=1
 order by e.id for update of e
 loop
  if exists(select 1 from public.original_madrasa_subjects() m
   where not exists(select 1 from public.subjects s where s.code=m.subject_code and s.name=m.subject_name and s.status='active'))
  then raise exception 'Original subject catalog is incomplete'; end if;
  insert into public.exam_subjects(exam_id,academic_year_id,class_id,subject_id,maximum_marks,pass_marks)
   select ex.id,ex.academic_year_id,c.id,s.id,100,33
    from public.original_madrasa_subjects() m
    join public.classes c on c.code=m.class_code and c.status='active'
    join public.subjects s on s.code=m.subject_code and s.name=m.subject_name and s.status='active'
    where not exists(select 1 from public.exam_subjects a where a.exam_id=ex.id and a.class_id=c.id)
    on conflict(exam_id,class_id,subject_id) do nothing;
 end loop;
end $backfill$;

-- Empty classes need no marks. Do not let an unstarted, populated class bypass publication checks.
create or replace function madrasa_private.check_exam_classes() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.grade_scales where id=new.grade_scale_id and name='At-Taysir Original GPA' and version=1)
 and exists(select 1 from public.enrollments e join public.students s on s.id=e.student_id
   where e.academic_year_id=new.academic_year_id and e.status='active' and s.status='active'
   and exists(select 1 from public.exam_subjects a where a.exam_id=new.id and a.class_id=e.class_id)
   and not exists(select 1 from public.exam_roster r where r.exam_id=new.id and r.class_id=e.class_id))
 then raise exception 'Class marks missing' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function madrasa_private.check_exam_classes() from public,anon,authenticated;
create or replace trigger check_exam_classes before update of status on public.exams
 for each row when (old.status='active' and new.status='published')
 execute function madrasa_private.check_exam_classes();

create or replace function public.save_madrasa_marks(p_actor text,p_exam uuid,p_class uuid,p_revision integer,p_cells jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare ex public.exams%rowtype; c jsonb; en uuid; es uuid; ab boolean; sc numeric; n integer; begin
 perform 1 from public.users where firebase_uid=p_actor and status='active' and role in ('super_admin','admin','teacher') for share; if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 select * into ex from public.exams where id=p_exam for update;
 if not found or ex.status<>'active' then raise exception 'Exam locked' using errcode='23514'; end if;
 if ex.revision<>p_revision then raise exception 'Marks changed' using errcode='40001'; end if;
 if jsonb_typeof(p_cells) is distinct from 'array' or jsonb_array_length(p_cells) not between 1 and 3000 then raise exception 'Invalid cells' using errcode='23514'; end if;
 if (select count(*) from jsonb_array_elements(p_cells))<>(select count(distinct ((v->>'enrollment_id')::uuid,(v->>'exam_subject_id')::uuid)) from jsonb_array_elements(p_cells) v) then raise exception 'Duplicate cells' using errcode='23514'; end if;
 -- Keep enrollment editable until the first valid save for this class.
 if exists(select 1 from public.grade_scales where id=ex.grade_scale_id and name='At-Taysir Original GPA' and version=1)
 and exists(select 1 from public.exam_subjects where exam_id=p_exam and class_id=p_class)
 and not exists(select 1 from public.exam_roster where exam_id=p_exam and class_id=p_class) then
  insert into public.exam_roster(exam_id,enrollment_id,class_id,student_name,student_code,roll)
   select p_exam,e.id,p_class,s.name,s.student_id,e.roll
   from public.enrollments e join public.students s on s.id=e.student_id
   where e.academic_year_id=ex.academic_year_id and e.class_id=p_class and e.status='active' and s.status='active'
   order by e.id limit 201 for share of e,s;
  if (select count(*) from public.exam_roster where exam_id=p_exam and class_id=p_class)>200 then
    raise exception 'Class limit exceeded' using errcode='23514';end if;
 end if;
 for c in select * from jsonb_array_elements(p_cells) loop
  en:=(c->>'enrollment_id')::uuid; es:=(c->>'exam_subject_id')::uuid; ab:=(c->>'absent')::boolean; sc:=(c->>'score')::numeric;
  if not exists(select 1 from public.exam_roster r where r.exam_id=p_exam and r.enrollment_id=en and r.class_id=p_class) or not exists(select 1 from public.exam_subjects s where s.id=es and s.exam_id=p_exam and s.class_id=p_class and (ab and sc is null or not ab and sc between 0 and s.maximum_marks)) then raise exception 'Invalid mark or scope' using errcode='23514'; end if;
  insert into public.marks(enrollment_id,exam_subject_id,academic_year_id,class_id,score,absent,entered_by) values(en,es,ex.academic_year_id,p_class,sc,ab,p_actor) on conflict(enrollment_id,exam_subject_id) do update set score=excluded.score,absent=excluded.absent,entered_by=p_actor,status='active',updated_at=clock_timestamp();
 end loop;
 update public.exams set revision=revision+1 where id=p_exam returning revision into n;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'marks_saved',p_exam::text||':'||p_class::text);return n;
end $$;
revoke all on function public.save_madrasa_marks(text,uuid,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.save_madrasa_marks(text,uuid,uuid,integer,jsonb) to service_role;
commit;
