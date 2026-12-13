-- V3.1: allow active Teacher accounts to publish only; all setup remains admin-only.
begin;
create or replace function public.manage_madrasa_results(p_actor text,p_action text,p_data jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare eid uuid; ex public.exams%rowtype; bid jsonb; sid uuid; cid uuid; begin
 if p_action='publish' then
  perform 1 from public.users where firebase_uid=p_actor and status='active' and role in ('super_admin','admin','teacher') for share;
  if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 else
  perform public.assert_madrasa_student_admin(p_actor);
 end if;
 if p_action='subject' then insert into public.subjects(code,name) values(p_data->>'code',p_data->>'name') returning id into eid;
 elsif p_action='scale' then
  if jsonb_typeof(p_data->'bands') is distinct from 'array' or jsonb_array_length(p_data->'bands') not between 2 and 20 or not exists(select 1 from jsonb_array_elements(p_data->'bands') b where (b->>'min_percent')::numeric=0) then raise exception 'Invalid bands' using errcode='23514'; end if;
  insert into public.grade_scales(name,version,status) values(p_data->>'name',(p_data->>'version')::int,'active') returning id into eid;
  for bid in select * from jsonb_array_elements(p_data->'bands') loop insert into public.grade_bands(scale_id,label,min_percent,grade_point) values(eid,bid->>'label',(bid->>'min_percent')::numeric,(bid->>'grade_point')::numeric); end loop;
 elsif p_action='exam' then
  perform 1 from public.academic_years where id=(p_data->>'year_id')::uuid and status='active' for share; if not found then raise exception 'Year not active' using errcode='23514'; end if;
  perform 1 from public.grade_scales where id=(p_data->>'scale_id')::uuid and status='active' for share; if not found then raise exception 'Scale not active' using errcode='23514'; end if;
  insert into public.exams(name,academic_year_id,grade_scale_id) values(p_data->>'name',(p_data->>'year_id')::uuid,(p_data->>'scale_id')::uuid) returning id into eid;
 elsif p_action in ('exam_subject','activate','publish') then
  eid:=(p_data->>'exam_id')::uuid; select * into ex from public.exams where id=eid for update;
  if not found then raise exception 'Exam missing' using errcode='23514'; end if;
  if p_action='exam_subject' then
   if ex.status<>'draft' then raise exception 'Exam locked' using errcode='23514'; end if;
   cid:=(p_data->>'class_id')::uuid; sid:=(p_data->>'subject_id')::uuid;
   perform 1 from public.classes where id=cid and status='active' for share; if not found then raise exception 'Class not active' using errcode='23514'; end if;
   perform 1 from public.subjects where id=sid and status='active' for share; if not found then raise exception 'Subject not active' using errcode='23514'; end if;
   if (p_data->>'pass')::numeric<=0 or (p_data->>'maximum')::numeric>10000 then raise exception 'Invalid marks' using errcode='23514'; end if;
   insert into public.exam_subjects(exam_id,academic_year_id,class_id,subject_id,maximum_marks,pass_marks) values(eid,ex.academic_year_id,cid,sid,(p_data->>'maximum')::numeric,(p_data->>'pass')::numeric) on conflict(exam_id,class_id,subject_id) do update set maximum_marks=excluded.maximum_marks,pass_marks=excluded.pass_marks;
  elsif p_action='activate' then
   if ex.status<>'draft' or ex.grade_scale_id is null or not exists(select 1 from public.grade_bands where scale_id=ex.grade_scale_id and min_percent=0) or not exists(select 1 from public.exam_subjects where exam_id=eid) then raise exception 'Incomplete exam setup' using errcode='23514'; end if;
   -- Snapshot only eligible active enrollments in configured classes. Lock rows against concurrent promotion/correction.
   perform e.id from public.enrollments e join public.students s on s.id=e.student_id where e.academic_year_id=ex.academic_year_id and e.status='active' and s.status='active' and exists(select 1 from public.exam_subjects es where es.exam_id=eid and es.class_id=e.class_id) order by e.id for share of e,s;
   insert into public.exam_roster(exam_id,enrollment_id,class_id,student_name,student_code,roll) select eid,e.id,e.class_id,s.name,s.student_id,e.roll from public.enrollments e join public.students s on s.id=e.student_id where e.academic_year_id=ex.academic_year_id and e.status='active' and s.status='active' and exists(select 1 from public.exam_subjects es where es.exam_id=eid and es.class_id=e.class_id);
   if exists(select 1 from public.exam_subjects es where es.exam_id=eid and not exists(select 1 from public.exam_roster r where r.exam_id=eid and r.class_id=es.class_id)) then raise exception 'Class has no eligible students' using errcode='23514'; end if;
   if exists(select 1 from public.exam_roster r where r.exam_id=eid group by r.class_id having count(*)>200) or exists(select 1 from public.exam_subjects es where es.exam_id=eid group by es.class_id having count(*)>15) then raise exception 'Class size or subject limit exceeded' using errcode='23514'; end if;
   update public.exams set status='active',revision=revision+1 where id=eid;
  else
   if p_data->>'confirmed_rules' is distinct from 'true' or ex.status<>'active' or not exists(select 1 from public.exam_roster where exam_id=eid) or exists(select 1 from public.exam_roster r join public.exam_subjects es on es.exam_id=r.exam_id and es.class_id=r.class_id where r.exam_id=eid and not exists(select 1 from public.marks m where m.enrollment_id=r.enrollment_id and m.exam_subject_id=es.id and m.status='active')) then raise exception 'Incomplete marks' using errcode='23514'; end if;
   update public.exams set status='published',revision=revision+1 where id=eid;
  end if;
 else raise exception 'Invalid action' using errcode='23514'; end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'result_'||p_action,eid::text);return eid;
end $$;
revoke all on function public.manage_madrasa_results(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.manage_madrasa_results(text,text,jsonb) to service_role;
commit;
