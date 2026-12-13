-- V5.0: Hifz is a student-level opt-in, not a separate class or login.
begin;
create table if not exists public.hifz_members (
 student_id uuid primary key references public.students(id), status text not null default 'active' check(status in ('active','inactive')), updated_at timestamptz not null default clock_timestamp(), updated_by text not null references public.users(firebase_uid));
alter table public.hifz_progress add column if not exists updated_at timestamptz not null default clock_timestamp();
alter table public.hifz_progress add column if not exists updated_by text references public.users(firebase_uid);
alter table public.hifz_progress add column if not exists archive_reason text;
-- Fail explicitly if legacy duplicate active records exist; do not silently delete history.
create unique index if not exists hifz_one_active_day on public.hifz_progress(enrollment_id,recorded_on) where status='active';
create index if not exists hifz_history_idx on public.hifz_progress(enrollment_id,recorded_on desc,id);
create table if not exists public.hifz_revisions (
 id uuid primary key default gen_random_uuid(), progress_id uuid not null references public.hifz_progress(id), actor_uid text not null references public.users(firebase_uid), previous_details jsonb not null, previous_status text not null, action text not null check(action in ('edit','archive')), reason text, created_at timestamptz not null default clock_timestamp());
do $$ declare t text; begin foreach t in array array['hifz_members','hifz_progress','hifz_revisions'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 execute format('grant select on public.%I to service_role',t);
end loop; end $$;
create or replace view public.hifz_directory with (security_invoker=true) as
 select e.id enrollment_id,e.student_id,s.student_id student_code,s.name student_name,e.roll,e.class_id,c.name class_name,e.academic_year_id,y.name year_name,y.start_date,y.end_date,s.admission_date,
 m.status member_status,m.updated_at member_version,
 (e.status='active' and s.status='active' and c.status='active' and y.status='active') eligible
 from public.enrollments e join public.students s on s.id=e.student_id join public.classes c on c.id=e.class_id join public.academic_years y on y.id=e.academic_year_id left join public.hifz_members m on m.student_id=s.id;
create or replace view public.hifz_history with (security_invoker=true) as
 select p.id,p.enrollment_id,d.student_id,d.student_code,d.student_name,d.class_name,d.roll,d.year_name,d.academic_year_id,p.recorded_on,p.details,p.status,p.archive_reason,p.updated_at,p.created_at,p.recorded_by,p.updated_by
 from public.hifz_progress p join public.hifz_directory d on d.enrollment_id=p.enrollment_id;
revoke all on public.hifz_directory,public.hifz_history from public,anon,authenticated,service_role;
grant select on public.hifz_directory,public.hifz_history to service_role;
create or replace function public.manage_madrasa_hifz(p_actor text,p_action text,p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare actor_role text; sid uuid; eid uuid; rid uuid; member public.hifz_members%rowtype; old public.hifz_progress%rowtype; d date; detail jsonb; k text; reason text; begin
 select role into actor_role from public.users where firebase_uid=p_actor and status='active' and role in ('super_admin','admin','teacher') for share;
 if not found then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_action='membership' then
  if actor_role='teacher' then raise exception 'Forbidden' using errcode='42501'; end if;
  sid:=(p_data->>'student_id')::uuid;
  perform 1 from public.students where id=sid for update; if not found then raise exception 'Student unavailable' using errcode='23514'; end if;
  select * into member from public.hifz_members where student_id=sid for update;
  if member.updated_at is distinct from (p_data->>'version')::timestamptz then raise exception 'Membership changed' using errcode='40001'; end if;
  if jsonb_typeof(p_data->'enabled') is distinct from 'boolean' then raise exception 'Invalid status' using errcode='23514'; end if;
  if (p_data->>'enabled')::boolean then
   if not exists(select 1 from public.hifz_directory where student_id=sid and eligible) then raise exception 'Active enrollment required' using errcode='23514'; end if;
  elsif member.student_id is null then raise exception 'Membership missing' using errcode='23514'; end if;
  insert into public.hifz_members(student_id,status,updated_by) values(sid,case when (p_data->>'enabled')::boolean then 'active' else 'inactive' end,p_actor)
   on conflict(student_id) do update set status=excluded.status,updated_by=p_actor,updated_at=clock_timestamp();
  insert into public.audit_logs(actor_uid,action,target) values(p_actor,case when (p_data->>'enabled')::boolean then 'hifz_enabled' else 'hifz_disabled' end,sid::text); return sid;
 elsif p_action='save' then
  eid:=(p_data->>'enrollment_id')::uuid; d:=(p_data->>'recorded_on')::date; detail:=p_data->'details';
  if d is null or d>(now() at time zone 'Asia/Dhaka')::date or jsonb_typeof(detail) is distinct from 'object' then raise exception 'Invalid daily record' using errcode='23514'; end if;
  foreach k in array array['sabak','sabki','amukhta','notes'] loop
   if jsonb_typeof(detail->k) is distinct from 'string' or length(detail->>k)>(case when k='notes' then 1000 else 300 end) then raise exception 'Invalid Hifz details' using errcode='23514'; end if;
  end loop;
  if length(btrim((detail->>'sabak')||(detail->>'sabki')||(detail->>'amukhta')||(detail->>'notes')))=0 or (detail - array['sabak','sabki','amukhta','notes'])<>'{}'::jsonb then raise exception 'Empty or unknown details' using errcode='23514'; end if;
  select student_id into sid from public.enrollments where id=eid;
  if not found then raise exception 'Enrollment unavailable' using errcode='23514'; end if;
  -- Lock student first, consistent with membership updates; serialize all its daily records.
  perform 1 from public.students where id=sid and status='active' and admission_date<=d for update; if not found then raise exception 'Student unavailable' using errcode='23514'; end if;
  perform 1 from public.hifz_members where student_id=sid and status='active' for share; if not found then raise exception 'Hifz not enabled' using errcode='23514'; end if;
  perform 1 from public.enrollments e join public.classes c on c.id=e.class_id join public.academic_years y on y.id=e.academic_year_id where e.id=eid and e.student_id=sid and e.status='active' and c.status='active' and y.status='active' and d between y.start_date and y.end_date for share of e,c,y;
  if not found then raise exception 'Enrollment/date unavailable' using errcode='23514'; end if;
  if exists(select 1 from public.hifz_progress p join public.enrollments e on e.id=p.enrollment_id where e.student_id=sid and p.recorded_on=d and p.status='active' and p.enrollment_id<>eid) then raise exception 'Student already recorded on this date' using errcode='23505'; end if;
  select * into old from public.hifz_progress where enrollment_id=eid and recorded_on=d and status='active' for update;
  if old.updated_at is distinct from (p_data->>'version')::timestamptz then raise exception 'Daily record changed' using errcode='40001'; end if;
  if old.id is null then
   insert into public.hifz_progress(enrollment_id,recorded_on,details,recorded_by,updated_by) values(eid,d,detail,p_actor,p_actor) returning id into rid;
  else
   rid:=old.id;
   insert into public.hifz_revisions(progress_id,actor_uid,previous_details,previous_status,action) values(rid,p_actor,old.details,old.status,'edit');
   update public.hifz_progress set details=detail,updated_by=p_actor,updated_at=clock_timestamp() where id=rid;
  end if;
  insert into public.audit_logs(actor_uid,action,target) values(p_actor,case when old.id is null then 'hifz_record_created' else 'hifz_record_edited' end,rid::text); return rid;
 elsif p_action='archive' then
  if actor_role='teacher' then raise exception 'Forbidden' using errcode='42501'; end if;
  rid:=(p_data->>'id')::uuid; reason:=btrim(coalesce(p_data->>'reason',''));
  if length(reason) not between 1 and 300 then raise exception 'Reason required' using errcode='23514'; end if;
  select * into old from public.hifz_progress where id=rid and status='active' for update;
  if not found or old.updated_at is distinct from (p_data->>'version')::timestamptz then raise exception 'Daily record changed' using errcode='40001'; end if;
  insert into public.hifz_revisions(progress_id,actor_uid,previous_details,previous_status,action,reason) values(rid,p_actor,old.details,old.status,'archive',reason);
  update public.hifz_progress set status='inactive',archive_reason=reason,updated_by=p_actor,updated_at=clock_timestamp() where id=rid;
  insert into public.audit_logs(actor_uid,action,target) values(p_actor,'hifz_record_archived',rid::text); return rid;
 end if;
 raise exception 'Invalid action' using errcode='23514';
end $$;
revoke all on function public.manage_madrasa_hifz(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.manage_madrasa_hifz(text,text,jsonb) to service_role;
commit;
