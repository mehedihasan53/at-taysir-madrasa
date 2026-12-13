-- V2.7: Teacher profiles, class/year management and transactional promotion.
begin;
alter table public.teachers add column if not exists designation text;
alter table public.teachers add column if not exists qualification text;
alter table public.teachers add column if not exists joining_date date;
alter table public.teachers add column if not exists updated_at timestamptz not null default now();
alter table public.classes add column if not exists updated_at timestamptz not null default now();
alter table public.academic_years add column if not exists updated_at timestamptz not null default now();
create unique index if not exists classes_sort_unique on public.classes(sort_order);
create index if not exists teachers_status_name_idx on public.teachers(status,name);
create or replace function public.save_madrasa_academic(p_actor text,p_kind text,p_id uuid,p_version timestamptz,p_data jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare rid uuid; old_class public.classes%rowtype; old_year public.academic_years%rowtype; linked text; st text:=p_data->>'status'; begin
 perform public.assert_madrasa_student_admin(p_actor);
 if st is null or st not in ('active','inactive') or (p_id is null and st<>'active') then raise exception 'Invalid status' using errcode='23514'; end if;
 if p_kind='teachers' then
  linked:=nullif(p_data->>'firebase_uid','');
  if linked is not null and not exists(select 1 from public.teachers where id=p_id and firebase_uid=linked) then
   perform 1 from public.users where firebase_uid=linked and role='teacher' and status='active' for share;
   if not found then raise exception 'Teacher account unavailable' using errcode='23514'; end if;
  end if;
  if p_id is null then
   insert into public.teachers(name,phone,designation,qualification,joining_date,firebase_uid,status) values(p_data->>'name',p_data->>'phone',p_data->>'designation',p_data->>'qualification',(p_data->>'joining_date')::date,linked,st) returning id into rid;
  else
   update public.teachers set name=p_data->>'name',phone=p_data->>'phone',designation=p_data->>'designation',qualification=p_data->>'qualification',joining_date=(p_data->>'joining_date')::date,firebase_uid=linked,status=st,updated_at=clock_timestamp() where id=p_id and updated_at=p_version returning id into rid;
  end if;
 elsif p_kind='classes' then
  -- Serialize class/year changes with promotion; row locks serialize ordinary admissions.
  perform pg_catalog.pg_advisory_xact_lock(72627001);
  if p_id is null then
   insert into public.classes(code,name,sort_order,status) values(p_data->>'code',p_data->>'name',(p_data->>'sort_order')::int,st) returning id into rid;
  else
   select * into old_class from public.classes where id=p_id and updated_at=p_version for update;
   if not found then raise exception 'Class changed' using errcode='40001'; end if;
   if (old_class.code<>p_data->>'code' or old_class.sort_order<>(p_data->>'sort_order')::int) and exists(select 1 from public.enrollments where class_id=p_id) then raise exception 'Class identity locked' using errcode='23514'; end if;
   if st='inactive' and exists(select 1 from public.enrollments e join public.academic_years y on y.id=e.academic_year_id join public.students s on s.id=e.student_id where e.class_id=p_id and e.status='active' and y.status='active' and s.status='active') then raise exception 'Active enrollments' using errcode='23514'; end if;
   update public.classes set code=p_data->>'code',name=p_data->>'name',sort_order=(p_data->>'sort_order')::int,status=st,updated_at=clock_timestamp() where id=p_id returning id into rid;
  end if;
 elsif p_kind='years' then
  perform pg_catalog.pg_advisory_xact_lock(72627001);
  if p_id is null then
   insert into public.academic_years(name,start_date,end_date,status) values(p_data->>'name',(p_data->>'start_date')::date,(p_data->>'end_date')::date,st) returning id into rid;
  else
   select * into old_year from public.academic_years where id=p_id and updated_at=p_version for update;
   if not found then raise exception 'Year changed' using errcode='40001'; end if;
   if (old_year.start_date<>(p_data->>'start_date')::date or old_year.end_date<>(p_data->>'end_date')::date) and (exists(select 1 from public.enrollments where academic_year_id=p_id) or exists(select 1 from public.exams where academic_year_id=p_id)) then raise exception 'Academic year dates locked' using errcode='23514'; end if;
   update public.academic_years set name=p_data->>'name',start_date=(p_data->>'start_date')::date,end_date=(p_data->>'end_date')::date,status=st,updated_at=clock_timestamp() where id=p_id returning id into rid;
  end if;
 else raise exception 'Invalid kind' using errcode='23514'; end if;
 if rid is null then raise exception 'Record changed' using errcode='40001'; end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,p_kind||case when p_id is null then '_created' else '_updated' end,rid::text);
 return rid;
end $$;
create or replace function public.promote_madrasa_class(p_actor text,p_data jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare sy uuid:=(p_data->>'source_year')::uuid; sc uuid:=(p_data->>'source_class')::uuid; ty uuid:=(p_data->>'target_year')::uuid; tc uuid:=(p_data->>'target_class')::uuid; src_year public.academic_years%rowtype; dst_year public.academic_years%rowtype; src_class public.classes%rowtype; dst_class public.classes%rowtype; item jsonb; e public.enrollments%rowtype; s public.students%rowtype; n integer:=0; begin
 perform public.assert_madrasa_student_admin(p_actor);
 perform pg_catalog.pg_advisory_xact_lock(72627001);
 if sy=ty or sc=tc or jsonb_typeof(p_data->'rows') is distinct from 'array' or jsonb_array_length(p_data->'rows') not between 1 and 200 then raise exception 'Invalid promotion' using errcode='23514'; end if;
 perform 1 from public.classes where id in (sc,tc) order by id for share;
 select * into src_class from public.classes where id=sc; select * into dst_class from public.classes where id=tc;
 if src_class.id is null or dst_class.id is null or dst_class.status<>'active' or dst_class.sort_order<=src_class.sort_order or exists(select 1 from public.classes where sort_order>src_class.sort_order and sort_order<dst_class.sort_order) then raise exception 'Target is not next class' using errcode='23514'; end if;
 perform 1 from public.academic_years where id in (sy,ty) order by id for share;
 select * into src_year from public.academic_years where id=sy; select * into dst_year from public.academic_years where id=ty;
 if src_year.id is null or dst_year.id is null or dst_year.status<>'active' or dst_year.start_date<=src_year.end_date then raise exception 'Target year invalid' using errcode='23514'; end if;
 -- Lock students in stable order before touching their enrollments, consistent with single-student edits.
 for item in select j.value from jsonb_array_elements(p_data->'rows') j order by (select student_id from public.enrollments where id=(j.value->>'id')::uuid) loop
  select * into e from public.enrollments where id=(item->>'id')::uuid;
  if not found then raise exception 'Source missing' using errcode='40001'; end if;
  select * into s from public.students where id=e.student_id and updated_at=(item->>'version')::timestamptz and status='active' for update;
  if not found then raise exception 'Student changed or inactive' using errcode='40001'; end if;
  select * into e from public.enrollments where id=(item->>'id')::uuid and academic_year_id=sy and class_id=sc and status='active' for share;
  if not found or e.student_id<>s.id then raise exception 'Source enrollment changed' using errcode='40001'; end if;
  if exists(select 1 from public.enrollments ex join public.academic_years y on y.id=ex.academic_year_id where ex.student_id=s.id and y.start_date>src_year.start_date) then raise exception 'Later enrollment exists' using errcode='23505'; end if;
  insert into public.enrollments(student_id,class_id,academic_year_id,roll) values(s.id,tc,ty,(item->>'roll')::int);
  update public.students set updated_at=clock_timestamp() where id=s.id;
  insert into public.audit_logs(actor_uid,action,target) values(p_actor,'student_promoted',s.id::text); n:=n+1;
 end loop;
 return n;
end $$;
create or replace function public.set_madrasa_teacher_photo(p_actor text,p_id uuid,p_version timestamptz,p_path text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_path is null or p_path !~ ('^'||p_id::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$') then return false; end if;
 update public.teachers set photo=p_path,updated_at=clock_timestamp() where id=p_id and updated_at=p_version;
 if not found then return false; end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'teacher_photo_updated',p_id::text); return true;
end $$;
revoke all on function public.save_madrasa_academic(text,text,uuid,timestamptz,jsonb),public.promote_madrasa_class(text,jsonb),public.set_madrasa_teacher_photo(text,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.save_madrasa_academic(text,text,uuid,timestamptz,jsonb),public.promote_madrasa_class(text,jsonb),public.set_madrasa_teacher_photo(text,uuid,timestamptz,text) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('teacher-photos','teacher-photos',false,2097152,array['image/jpeg','image/png','image/webp']) on conflict(id) do update set public=false,file_size_limit=2097152,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
commit;
