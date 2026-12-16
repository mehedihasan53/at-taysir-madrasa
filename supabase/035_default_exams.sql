-- Run after 032 and original result alignment. No existing grades or rosters are rewritten.
begin;
set local lock_timeout='5s';
alter table public.exams add column if not exists default_term smallint check(default_term between 1 and 4);
create unique index if not exists one_default_exam_per_term on public.exams(academic_year_id,default_term) where default_term is not null;

create or replace function madrasa_private.exam_term(n text) returns smallint
language sql immutable set search_path='' as $$
 select (case regexp_replace(translate(lower(trim(n)),'০১২৩৪৫৬৭৮৯','0123456789'),'[[:space:]]+[0-9]{4}$','')
 when '1ম সাময়িক পরীক্ষা' then 1 when '1ম সাময়িক পরীক্ষা' then 1 when 'প্রথম সাময়িক পরীক্ষা' then 1 when 'প্রথম সাময়িক পরীক্ষা' then 1
 when 'first terminal' then 1 when 'first terminal examination' then 1
 when '2য় সাময়িক পরীক্ষা' then 2 when '2য় সাময়িক পরীক্ষা' then 2 when 'দ্বিতীয় সাময়িক পরীক্ষা' then 2 when 'দ্বিতীয় সাময়িক পরীক্ষা' then 2
 when 'second terminal' then 2 when 'second terminal examination' then 2
 when '3য় সাময়িক পরীক্ষা' then 3 when '3য় সাময়িক পরীক্ষা' then 3 when 'তৃতীয় সাময়িক পরীক্ষা' then 3 when 'তৃতীয় সাময়িক পরীক্ষা' then 3
 when 'third terminal' then 3 when 'third terminal examination' then 3
 when 'বার্ষিক পরীক্ষা' then 4 when 'annual' then 4 when 'annual exam' then 4 when 'annual examination' then 4 end)::smallint
$$;

create or replace function madrasa_private.ensure_year_exams(y uuid) returns void
language plpgsql security definer set search_path='' as $$
declare scale uuid; eid uuid; term integer; title text; names text[]:=array['১ম সাময়িক পরীক্ষা','২য় সাময়িক পরীক্ষা','৩য় সাময়িক পরীক্ষা','বার্ষিক পরীক্ষা'];
begin
 perform 1 from public.academic_years where id=y and status='active' for update;
 if not found then return; end if;
 select id into strict scale from public.grade_scales where name='At-Taysir Original GPA' and version=1 and status='active';
 if exists(select 1 from public.original_madrasa_subjects() m where not exists(
   select 1 from public.subjects s where s.code=m.subject_code and s.name=m.subject_name and s.status='active'))
 then raise exception 'Missing original subjects'; end if;
 for term in 1..4 loop
  title:=names[term];
  select id into eid from public.exams where academic_year_id=y and
    (default_term=term or (default_term is null and madrasa_private.exam_term(name)=term))
   order by (default_term is not null) desc,(status='active') desc,(name=title) desc,id limit 1 for update;
  if eid is null then
   insert into public.exams(academic_year_id,name,grade_scale_id,default_term)
    values(y,title,scale,term) returning id into eid;
  elsif not exists(select 1 from public.exams where id=eid and grade_scale_id=scale and status in ('draft','active')) then
   continue; -- never reopen published/archived exams or change custom scales
  else
   update public.exams set default_term=term where id=eid and default_term is null;
  end if;
  insert into public.exam_subjects(exam_id,academic_year_id,class_id,subject_id,maximum_marks,pass_marks)
   select eid,y,c.id,s.id,100,33 from public.original_madrasa_subjects() m
   join public.classes c on c.code=m.class_code and c.status='active'
   join public.subjects s on s.code=m.subject_code
   on conflict(exam_id,class_id,subject_id) do nothing;
  update public.exams set status='active',revision=revision+1 where id=eid and status='draft';
 end loop;
end $$;

create or replace function madrasa_private.on_exam_year() returns trigger
language plpgsql security definer set search_path='' as $$
begin perform madrasa_private.ensure_year_exams(new.id);return new;end $$;
create or replace trigger default_exam_year after insert or update of status on public.academic_years
 for each row when (new.status='active') execute function madrasa_private.on_exam_year();

create or replace function madrasa_private.guard_default_exam() returns trigger
language plpgsql security definer set search_path='' as $$
declare term smallint;
begin
 if tg_op='INSERT' then
  term:=madrasa_private.exam_term(new.name);
  if term is not null then
   perform 1 from public.academic_years where id=new.academic_year_id for update;
   if exists(select 1 from public.exams where academic_year_id=new.academic_year_id and
     (default_term=term or madrasa_private.exam_term(name)=term))
   then raise exception 'Exam already exists' using errcode='23505';end if;
  end if;
 elsif new.default_term is not null and new.status='published' and old.status='active' then
  if exists(select 1 from public.enrollments e join public.students s on s.id=e.student_id
    where e.academic_year_id=new.academic_year_id and e.status='active' and s.status='active'
    and exists(select 1 from public.exam_subjects x where x.exam_id=new.id and x.class_id=e.class_id)
    and not exists(select 1 from public.exam_roster r where r.exam_id=new.id and r.class_id=e.class_id))
  then raise exception 'Class marks missing' using errcode='23514';end if;
 end if;
 return new;
end $$;
create or replace trigger guard_default_exam before insert or update of status on public.exams
 for each row execute function madrasa_private.guard_default_exam();
revoke all on function madrasa_private.ensure_year_exams(uuid),madrasa_private.on_exam_year(),madrasa_private.guard_default_exam(),madrasa_private.exam_term(text) from public,anon,authenticated,service_role;

do $$ declare y uuid;begin
 for y in select id from public.academic_years where status='active' order by id loop
 perform madrasa_private.ensure_year_exams(y);
 end loop;
end $$;

create or replace function public.save_madrasa_marks(p_actor text,p_exam uuid,p_class uuid,p_revision integer,p_cells jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare ex public.exams%rowtype; c jsonb; en uuid; es uuid; ab boolean; sc numeric; n integer; begin
 perform 1 from public.users where firebase_uid=p_actor and status='active' and role in ('super_admin','admin','teacher') for share; if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 select * into ex from public.exams where id=p_exam for update;
 if not found or ex.status<>'active' then raise exception 'Exam locked' using errcode='23514'; end if;
 if ex.revision<>p_revision then raise exception 'Marks changed' using errcode='40001'; end if;
 if jsonb_typeof(p_cells) is distinct from 'array' or jsonb_array_length(p_cells) not between 1 and 3000 then raise exception 'Invalid cells' using errcode='23514'; end if;
 if (select count(*) from jsonb_array_elements(p_cells))<>(select count(distinct ((v->>'enrollment_id')::uuid,(v->>'exam_subject_id')::uuid)) from jsonb_array_elements(p_cells) v) then raise exception 'Duplicate cells' using errcode='23514'; end if;
 -- Keep enrollment editable until the first valid save for this class.
 if ex.default_term is not null and not exists(select 1 from public.exam_roster where exam_id=p_exam and class_id=p_class) then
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
-- Keep enrollment scope and roll frozen as soon as an exam roster is captured.

commit;
