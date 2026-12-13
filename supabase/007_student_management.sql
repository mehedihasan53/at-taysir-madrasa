-- Phase 1 student management. Run after V2.4. No student records seeded.
begin;
alter table public.students add column if not exists updated_at timestamptz not null default now();
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.students'::regclass and conname='student_birth_admission_order') then alter table public.students add constraint student_birth_admission_order check(birth_date<=admission_date) not valid; end if;
end $$;
create index if not exists students_created_idx on public.students(created_at desc,id);
create index if not exists enrollments_student_idx on public.enrollments(student_id);
-- Every mutation locks the current actor; deactivation serializes with writes.
create or replace function public.assert_madrasa_student_admin(p_actor text) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.users where firebase_uid=p_actor and role in ('super_admin','admin') and status='active' for share;
 if not found then raise exception 'Not authorized' using errcode='42501'; end if;
end $$;
create or replace function public.create_madrasa_year(p_actor text,p_data jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare y uuid; begin
 perform public.assert_madrasa_student_admin(p_actor);
 insert into public.academic_years(name,start_date,end_date) values(trim(p_data->>'name'),(p_data->>'start_date')::date,(p_data->>'end_date')::date) returning id into y;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'academic_year_created',y::text); return y;
end $$;
create or replace function public.save_madrasa_student(p_actor text,p_id uuid,p_version timestamptz,p_data jsonb,p_enrollment jsonb,p_enrollment_id uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare sid uuid; cid uuid; yid uuid; r integer; old_class uuid; old_roll integer; old_year uuid; cur_status text; begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_enrollment is not null then
  cid:=(p_enrollment->>'class_id')::uuid; yid:=(p_enrollment->>'academic_year_id')::uuid; r:=(p_enrollment->>'roll')::integer;
  perform 1 from public.classes where id=cid and status='active' for share; if not found then raise exception 'Class not active' using errcode='23514'; end if;
  perform 1 from public.academic_years where id=yid and status='active' for share; if not found then raise exception 'Academic year not active' using errcode='23514'; end if;
 end if;
 if p_id is null then
  if p_enrollment is null or p_data->>'status'<>'active' then raise exception 'Active enrollment required' using errcode='23514'; end if;
  sid:=gen_random_uuid();
  insert into public.students(id,student_id,name,birth_date,father,mother,guardian_phone,whatsapp,address,admission_date,status) values(sid,'AT-'||upper(replace(sid::text,'-','')),p_data->>'name',(p_data->>'birth_date')::date,p_data->>'father',p_data->>'mother',p_data->>'guardian_phone',p_data->>'whatsapp',p_data->>'address',(p_data->>'admission_date')::date,'active');
  insert into public.enrollments(student_id,class_id,academic_year_id,roll) values(sid,cid,yid,r);
  insert into public.audit_logs(actor_uid,action,target) values(p_actor,'student_created',sid::text);
 else
  select id,status into sid,cur_status from public.students where id=p_id and updated_at=p_version for update;
  if not found then raise exception 'Student changed or missing' using errcode='40001'; end if;
  if p_data is not null then
   update public.students set name=p_data->>'name',birth_date=(p_data->>'birth_date')::date,father=p_data->>'father',mother=p_data->>'mother',guardian_phone=p_data->>'guardian_phone',whatsapp=p_data->>'whatsapp',address=p_data->>'address',admission_date=(p_data->>'admission_date')::date,status=p_data->>'status',updated_at=clock_timestamp() where id=sid;
   insert into public.audit_logs(actor_uid,action,target) values(p_actor,'student_updated',sid::text);
  elsif p_enrollment is not null then
   if cur_status<>'active' then raise exception 'Student not active' using errcode='23514'; end if;
   update public.students set updated_at=clock_timestamp() where id=sid;
  else raise exception 'Empty update' using errcode='23514'; end if;
  if p_enrollment is not null then
   if p_enrollment_id is null then
    if coalesce(p_data->>'status',cur_status)<>'active' then raise exception 'Student not active' using errcode='23514'; end if;
    insert into public.enrollments(student_id,class_id,academic_year_id,roll) values(sid,cid,yid,r);
    insert into public.audit_logs(actor_uid,action,target) values(p_actor,'student_enrolled',sid::text);
   else
    select class_id,roll,academic_year_id into old_class,old_roll,old_year from public.enrollments where id=p_enrollment_id and student_id=sid and status='active' for update;
    if not found or old_year<>yid then raise exception 'Enrollment unavailable' using errcode='23514'; end if;
    if old_class<>cid or old_roll<>r then
     if exists(select 1 from public.marks where enrollment_id=p_enrollment_id) or exists(select 1 from public.invoices where enrollment_id=p_enrollment_id) or exists(select 1 from public.hifz_progress where enrollment_id=p_enrollment_id) then raise exception 'Enrollment has academic or financial history' using errcode='23514'; end if;
     update public.enrollments set class_id=cid,roll=r where id=p_enrollment_id;
     insert into public.audit_logs(actor_uid,action,target) values(p_actor,'enrollment_corrected',sid::text);
    end if;
   end if;
  end if;
 end if; return sid;
end $$;
create or replace function public.set_madrasa_student_photo(p_actor text,p_id uuid,p_version timestamptz,p_path text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_path is null or p_path !~ ('^'||p_id::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$') then return false; end if;
 update public.students set photo=p_path,updated_at=clock_timestamp() where id=p_id and updated_at=p_version;
 if not found then return false; end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'student_photo_updated',p_id::text); return true;
end $$;
revoke all on function public.assert_madrasa_student_admin(text),public.create_madrasa_year(text,jsonb),public.save_madrasa_student(text,uuid,timestamptz,jsonb,jsonb,uuid),public.set_madrasa_student_photo(text,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.assert_madrasa_student_admin(text),public.create_madrasa_year(text,jsonb),public.save_madrasa_student(text,uuid,timestamptz,jsonb,jsonb,uuid),public.set_madrasa_student_photo(text,uuid,timestamptz,text) to service_role;
-- Ensure earlier existing bucket remains private.
update storage.buckets set public=false,file_size_limit=2097152,allowed_mime_types=array['image/jpeg','image/png','image/webp'] where id='student-photos';
commit;
