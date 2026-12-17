begin;
create table if not exists public.users (firebase_uid text primary key, email text not null unique, name text, role text not null check(role in ('super_admin','admin','teacher')), status text not null default 'pending' check(status in ('pending','active','inactive','rejected')), created_at timestamptz not null default now());
create unique index if not exists one_active_owner on public.users(role) where role='super_admin' and status='active';
create table if not exists public.students (id uuid primary key default gen_random_uuid(), student_id text unique not null, name text not null, birth_date date not null, father text not null, mother text not null, guardian_phone text not null, whatsapp text, address text not null, admission_date date not null, photo text, status text not null default 'active' check(status in ('active','passed','left')), created_at timestamptz default now());
create table if not exists public.teachers (id uuid primary key default gen_random_uuid(), name text not null, phone text, photo text, firebase_uid text unique references public.users(firebase_uid), status text not null default 'active' check(status in ('active','inactive')));
create table if not exists public.classes (id uuid primary key default gen_random_uuid(), code text unique not null, name text not null, sort_order integer not null, status text not null default 'active' check(status in ('active','inactive')));
create table if not exists public.academic_years (id uuid primary key default gen_random_uuid(), name text unique not null, start_date date not null, end_date date not null check(end_date>=start_date), status text not null default 'active' check(status in ('active','inactive')));
create table if not exists public.enrollments (id uuid primary key default gen_random_uuid(), student_id uuid not null references public.students(id), class_id uuid not null references public.classes(id), academic_year_id uuid not null references public.academic_years(id), roll integer not null check(roll>0), status text not null default 'active' check(status in ('active','inactive')), unique(student_id,academic_year_id), unique(class_id,academic_year_id,roll));
create table if not exists public.audit_logs (id uuid primary key default gen_random_uuid(), actor_uid text references public.users(firebase_uid), action text not null, target text, created_at timestamptz not null default now());
insert into public.classes(code,name,sort_order) values ('play','প্লে',0),('nursery','নার্সারি',1),('1','প্রথম',2),('2','দ্বিতীয়',3),('3','তৃতীয়',4),('4','চতুর্থ',5),('5','পঞ্চম',6) on conflict(code) do nothing;
do $$ declare t text; begin foreach t in array array['users','students','teachers','classes','academic_years','enrollments','audit_logs'] loop execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from public, anon, authenticated',t); execute format('grant select, insert, update on public.%I to service_role',t); execute format('revoke delete, truncate on public.%I from service_role',t); end loop; end $$;
commit;
-- Run after 001_foundation.sql. Safe to run again. Fails rather than silently deactivating existing admins.
begin;
create unique index if not exists one_active_regular_admin on public.users(role) where role='admin' and status='active';
revoke update, delete, truncate on public.audit_logs from service_role;
-- Account registration and owner bootstrap are logged in the same transaction.
create or replace function public.log_madrasa_user_creation() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.audit_logs(actor_uid, action, target) values(new.firebase_uid, case when new.role='super_admin' then 'owner_bootstrap' else 'registration_requested' end, new.firebase_uid);
  return new;
end;
$$;
drop trigger if exists madrasa_user_creation on public.users;
create trigger madrasa_user_creation after insert on public.users for each row execute function public.log_madrasa_user_creation();
-- Atomic approval and audit. Active status and custom claim are both required by the server.
create or replace function public.approve_madrasa_user(p_actor text,p_uid text,p_role text) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_role is null or p_role not in ('admin','teacher') then return false; end if;
  perform 1 from public.users where firebase_uid=p_actor and role='super_admin' and status='active' for update;
  if not found then return false; end if;
  update public.users set status='active' where firebase_uid=p_uid and role=p_role and status='pending';
  if not found then return false; end if;
  insert into public.audit_logs(actor_uid,action,target) values(p_actor,'registration_approved',p_uid);
  return true;
end;
$$;
revoke all on function public.approve_madrasa_user(text,text,text) from public, anon, authenticated;
grant execute on function public.approve_madrasa_user(text,text,text) to service_role;
revoke all on function public.log_madrasa_user_creation() from public, anon, authenticated;
grant execute on function public.log_madrasa_user_creation() to service_role;
commit;
-- Run after 001 and 002. No real student records are seeded.
begin;
create unique index if not exists users_email_lower_unique on public.users(lower(email));
create index if not exists users_status_idx on public.users(status,role);
create index if not exists students_status_name_idx on public.students(status,name);
create index if not exists enrollments_year_class_idx on public.enrollments(academic_year_id,class_id,status);
create index if not exists audit_actor_time_idx on public.audit_logs(actor_uid,created_at desc);
create table if not exists public.subjects (
 id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, status text not null default 'active' check(status in ('active','inactive')));
create table if not exists public.grade_scales (
 id uuid primary key default gen_random_uuid(), name text not null, version integer not null check(version>0), status text not null default 'inactive' check(status in ('active','inactive')), unique(name,version));
create table if not exists public.grade_bands (
 id uuid primary key default gen_random_uuid(), scale_id uuid not null references public.grade_scales(id), label text not null, min_percent numeric(5,2) not null check(min_percent between 0 and 100), grade_point numeric(5,2) check(grade_point>=0), unique(scale_id,min_percent));
create table if not exists public.exams (
 id uuid primary key default gen_random_uuid(), academic_year_id uuid not null references public.academic_years(id), name text not null, grade_scale_id uuid references public.grade_scales(id), status text not null default 'draft' check(status in ('draft','active','published','archived')), unique(academic_year_id,name), unique(id,academic_year_id));
create table if not exists public.exam_subjects (
 id uuid primary key default gen_random_uuid(), exam_id uuid not null, academic_year_id uuid not null, class_id uuid not null references public.classes(id), subject_id uuid not null references public.subjects(id), maximum_marks numeric(8,2) not null check(maximum_marks>0), pass_marks numeric(8,2) not null check(pass_marks between 0 and maximum_marks), foreign key(exam_id,academic_year_id) references public.exams(id,academic_year_id), unique(exam_id,class_id,subject_id), unique(id,academic_year_id,class_id));
create unique index if not exists enrollment_scope_unique on public.enrollments(id,academic_year_id,class_id);
create table if not exists public.marks (
 id uuid primary key default gen_random_uuid(), enrollment_id uuid not null, exam_subject_id uuid not null, academic_year_id uuid not null, class_id uuid not null, score numeric(8,2), absent boolean not null default false, entered_by text not null references public.users(firebase_uid), updated_at timestamptz not null default now(), status text not null default 'active' check(status in ('active','inactive')), check((absent and score is null) or (not absent and score is not null and score>=0)), foreign key(enrollment_id,academic_year_id,class_id) references public.enrollments(id,academic_year_id,class_id), foreign key(exam_subject_id,academic_year_id,class_id) references public.exam_subjects(id,academic_year_id,class_id), unique(enrollment_id,exam_subject_id));
create or replace function public.validate_madrasa_marks() returns trigger language plpgsql security invoker set search_path='' as $$
declare cap numeric; begin
 select maximum_marks into strict cap from public.exam_subjects where id=new.exam_subject_id for share;
 if new.score>cap then raise exception 'Marks exceed maximum'; end if;
 return new;
end $$;
drop trigger if exists madrasa_validate_marks on public.marks;
create trigger madrasa_validate_marks before insert or update on public.marks for each row execute function public.validate_madrasa_marks();
create or replace function public.protect_exam_maximum() returns trigger language plpgsql security invoker set search_path='' as $$
begin if new.maximum_marks<>old.maximum_marks and exists(select 1 from public.marks where exam_subject_id=old.id) then raise exception 'Maximum is locked after marks entry'; end if; return new; end $$;
drop trigger if exists madrasa_protect_exam_maximum on public.exam_subjects;
create trigger madrasa_protect_exam_maximum before update on public.exam_subjects for each row execute function public.protect_exam_maximum();
create table if not exists public.fee_types (
 id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, status text not null default 'active' check(status in ('active','inactive')));
insert into public.fee_types(code,name) values ('admission','ভর্তি ফি'),('monthly','মাসিক বেতন'),('exam','পরীক্ষার ফি'),('canteen_arrears','ক্যান্টিন বকেয়া') on conflict(code) do nothing;
create table if not exists public.invoices (
 id uuid primary key default gen_random_uuid(), enrollment_id uuid not null references public.enrollments(id), fee_type_id uuid not null references public.fee_types(id), billing_period text not null check(length(trim(billing_period))>0), amount numeric(12,2) not null check(amount>0), due_date date, status text not null default 'open' check(status in ('open','void')), created_at timestamptz not null default now(), unique(enrollment_id,fee_type_id,billing_period));
create table if not exists public.payments (
 id uuid primary key default gen_random_uuid(), invoice_id uuid not null references public.invoices(id), receipt_number text not null unique, amount numeric(12,2) not null check(amount>0), received_by text not null references public.users(firebase_uid), paid_at timestamptz not null default now(), status text not null default 'posted' check(status in ('posted','void')), void_reason text, check(status<>'void' or length(trim(coalesce(void_reason,'')))>0));
create index if not exists payments_invoice_idx on public.payments(invoice_id,status);
create table if not exists public.notices (
 id uuid primary key default gen_random_uuid(), title text not null, body text not null, title_en text, body_en text, status text not null default 'draft' check(status in ('draft','published','archived')), published_at timestamptz, created_by text references public.users(firebase_uid), created_at timestamptz not null default now(), check(status<>'published' or published_at is not null));
create table if not exists public.hifz_progress (
 id uuid primary key default gen_random_uuid(), enrollment_id uuid not null references public.enrollments(id), recorded_on date not null, details jsonb not null default '{}'::jsonb check(jsonb_typeof(details)='object'), recorded_by text references public.users(firebase_uid), status text not null default 'active' check(status in ('active','inactive')), created_at timestamptz not null default now());
-- Application access is server-only. Financial writes intentionally disabled until Phase 3 RPCs are implemented.
do $$ declare t text; begin foreach t in array array['subjects','grade_scales','grade_bands','exams','exam_subjects','marks','fee_types','invoices','payments','notices','hifz_progress'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated, service_role',t);
 execute format('grant select on public.%I to service_role',t);
 end loop; end $$;
-- All future modules remain read-only to the application until their authorized APIs are added.
revoke all on function public.validate_madrasa_marks(),public.protect_exam_maximum() from public,anon,authenticated;
grant execute on function public.validate_madrasa_marks(),public.protect_exam_maximum() to service_role;
commit;
begin;
-- Shared counters work across serverless instances. No browser access.
create table if not exists public.auth_rate_limits (bucket text primary key, window_start timestamptz not null, hits integer not null check(hits>0));
alter table public.auth_rate_limits enable row level security;
revoke all on public.auth_rate_limits from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.auth_rate_limits to service_role;
create or replace function public.consume_madrasa_rate_limit(p_bucket text,p_limit integer,p_seconds integer) returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer; current_time_value timestamptz:=clock_timestamp(); begin
 if p_bucket is null or length(p_bucket)>180 or p_limit not between 1 and 100 or p_seconds not between 1 and 3600 then return false; end if;
 insert into public.auth_rate_limits as limits(bucket,window_start,hits) values(p_bucket,current_time_value,1)
 on conflict(bucket) do update set hits=case when limits.window_start<=current_time_value-make_interval(secs=>p_seconds) then 1 else least(limits.hits+1,101) end,
 window_start=case when limits.window_start<=current_time_value-make_interval(secs=>p_seconds) then current_time_value else limits.window_start end returning hits into n;
 return n<=p_limit;
end $$;
create or replace function public.change_madrasa_account_status(p_actor text,p_uid text,p_action text) returns boolean language plpgsql security invoker set search_path='' as $$
declare old_status text; new_status text; begin
 perform 1 from public.users where firebase_uid=p_actor and role='super_admin' and status='active' for update;
 if not found or p_actor=p_uid then return false; end if;
 select status into old_status from public.users where firebase_uid=p_uid and role in ('admin','teacher') for update;
 if not found then return false; end if;
 new_status:=case when p_action='reject' and old_status='pending' then 'rejected' when p_action='deactivate' and old_status='active' then 'inactive' else null end;
 if new_status is null then return false; end if;
 update public.users set status=new_status where firebase_uid=p_uid;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'account_'||new_status,p_uid);
 return true;
end $$;
revoke all on function public.consume_madrasa_rate_limit(text,integer,integer),public.change_madrasa_account_status(text,text,text) from public,anon,authenticated;
grant execute on function public.consume_madrasa_rate_limit(text,integer,integer),public.change_madrasa_account_status(text,text,text) to service_role;
-- Private student photos only; object access remains server-side. No browser policy added.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('student-photos','student-photos',false,2097152,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
-- Audit successful session creation; no password, token or private student details are stored.
create or replace function public.record_madrasa_login(p_uid text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.users where firebase_uid=p_uid and status='active' for share;
 if not found then return false; end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_uid,'session_created',p_uid);
 return true;
end $$;
revoke all on function public.record_madrasa_login(text) from public,anon,authenticated;
grant execute on function public.record_madrasa_login(text) to service_role;
commit;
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
-- V3 result module. Requires 001,002,004,005,007,009. No grading rules are guessed.
begin;
alter table public.exams add column if not exists revision integer not null default 0;
create table if not exists public.exam_roster (
 exam_id uuid not null references public.exams(id), enrollment_id uuid not null references public.enrollments(id), class_id uuid not null references public.classes(id), student_name text not null, student_code text not null, roll integer not null, primary key(exam_id,enrollment_id), unique(exam_id,class_id,roll));
alter table public.exam_roster enable row level security;
revoke all on public.exam_roster from public,anon,authenticated,service_role;
grant select,insert on public.exam_roster to service_role;
grant insert on public.subjects,public.grade_scales,public.grade_bands,public.exams,public.exam_subjects,public.marks to service_role;
grant update on public.exams,public.marks,public.exam_subjects to service_role;
create index if not exists exam_roster_class_idx on public.exam_roster(exam_id,class_id);
create index if not exists marks_exam_subject_idx on public.marks(exam_subject_id);
create or replace function public.manage_madrasa_results(p_actor text,p_action text,p_data jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare eid uuid; ex public.exams%rowtype; bid jsonb; sid uuid; cid uuid; begin
 perform public.assert_madrasa_student_admin(p_actor);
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
create or replace function public.save_madrasa_marks(p_actor text,p_exam uuid,p_class uuid,p_revision integer,p_cells jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare ex public.exams%rowtype; c jsonb; en uuid; es uuid; ab boolean; sc numeric; n integer; begin
 perform 1 from public.users where firebase_uid=p_actor and status='active' and role in ('super_admin','admin','teacher') for share; if not found then raise exception 'Not authorized' using errcode='42501'; end if;
 select * into ex from public.exams where id=p_exam for update;
 if not found or ex.status<>'active' then raise exception 'Exam locked' using errcode='23514'; end if;
 if ex.revision<>p_revision then raise exception 'Marks changed' using errcode='40001'; end if;
 if jsonb_typeof(p_cells) is distinct from 'array' or jsonb_array_length(p_cells) not between 1 and 3000 then raise exception 'Invalid cells' using errcode='23514'; end if;
 if (select count(*) from jsonb_array_elements(p_cells))<>(select count(distinct ((v->>'enrollment_id')::uuid,(v->>'exam_subject_id')::uuid)) from jsonb_array_elements(p_cells) v) then raise exception 'Duplicate cells' using errcode='23514'; end if;
 for c in select * from jsonb_array_elements(p_cells) loop
  en:=(c->>'enrollment_id')::uuid; es:=(c->>'exam_subject_id')::uuid; ab:=(c->>'absent')::boolean; sc:=(c->>'score')::numeric;
  if not exists(select 1 from public.exam_roster r where r.exam_id=p_exam and r.enrollment_id=en and r.class_id=p_class) or not exists(select 1 from public.exam_subjects s where s.id=es and s.exam_id=p_exam and s.class_id=p_class and (ab and sc is null or not ab and sc between 0 and s.maximum_marks)) then raise exception 'Invalid mark or scope' using errcode='23514'; end if;
  insert into public.marks(enrollment_id,exam_subject_id,academic_year_id,class_id,score,absent,entered_by) values(en,es,ex.academic_year_id,p_class,sc,ab,p_actor) on conflict(enrollment_id,exam_subject_id) do update set score=excluded.score,absent=excluded.absent,entered_by=p_actor,status='active',updated_at=clock_timestamp();
 end loop;
 update public.exams set revision=revision+1 where id=p_exam returning revision into n;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'marks_saved',p_exam::text||':'||p_class::text);return n;
end $$;
-- Keep enrollment scope and roll frozen as soon as an exam roster is captured.
create or replace function public.protect_madrasa_exam_roster() returns trigger language plpgsql security invoker set search_path='' as $$begin
 if (new.class_id,new.academic_year_id,new.student_id,new.roll) is distinct from (old.class_id,old.academic_year_id,old.student_id,old.roll) and exists(select 1 from public.exam_roster where enrollment_id=old.id) then raise exception 'Exam roster locked' using errcode='23514';end if;return new;end $$;
drop trigger if exists madrasa_exam_roster_guard on public.enrollments;
create trigger madrasa_exam_roster_guard before update on public.enrollments for each row execute function public.protect_madrasa_exam_roster();
revoke all on function public.manage_madrasa_results(text,text,jsonb),public.save_madrasa_marks(text,uuid,uuid,integer,jsonb),public.protect_madrasa_exam_roster() from public,anon,authenticated;
grant execute on function public.manage_madrasa_results(text,text,jsonb),public.save_madrasa_marks(text,uuid,uuid,integer,jsonb),public.protect_madrasa_exam_roster() to service_role;
commit;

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
-- V4.0: Admin-only finance writes through transactional RPCs. Existing records retained.
begin;
alter table public.payments add column if not exists request_id uuid;
alter table public.payments add column if not exists method text not null default 'cash' check(method in ('cash','bank','bkash','nagad','other'));
alter table public.payments add column if not exists reference text check(length(reference)<=120);
alter table public.payments add column if not exists balance_after numeric(12,2) check(balance_after>=0);
alter table public.payments add column if not exists voided_at timestamptz;
alter table public.payments add column if not exists voided_by text references public.users(firebase_uid);
create unique index if not exists finance_payment_request on public.payments(request_id) where request_id is not null;
alter table public.invoices add column if not exists void_reason text;
alter table public.invoices add column if not exists voided_at timestamptz;
alter table public.invoices add column if not exists voided_by text references public.users(firebase_uid);
create table if not exists public.fee_rates (
 id uuid primary key default gen_random_uuid(), academic_year_id uuid not null references public.academic_years(id), class_id uuid not null references public.classes(id), fee_type_id uuid not null references public.fee_types(id), amount numeric(12,2) not null check(amount>0), updated_at timestamptz not null default now(), unique(academic_year_id,class_id,fee_type_id));
create table if not exists public.cash_entries (
 id uuid primary key default gen_random_uuid(), request_id uuid not null unique, kind text not null check(kind in ('income','expense')), category text not null check(length(trim(category)) between 1 and 100), description text not null check(length(trim(description)) between 1 and 300), amount numeric(12,2) not null check(amount>0), method text not null check(method in ('cash','bank','bkash','nagad','other')), recorded_by text not null references public.users(firebase_uid), recorded_at timestamptz not null default now(), status text not null default 'posted' check(status in ('posted','void')), void_reason text, voided_at timestamptz, voided_by text references public.users(firebase_uid), check(status<>'void' or length(trim(coalesce(void_reason,'')))>0));
-- Reissue a void invoice while retaining its history; only one open invoice per fee/period.
alter table public.invoices drop constraint if exists invoices_enrollment_id_fee_type_id_billing_period_key;
create unique index if not exists finance_one_open_invoice on public.invoices(enrollment_id,fee_type_id,billing_period) where status='open';
create index if not exists finance_invoices_enrollment on public.invoices(enrollment_id,status);
create index if not exists finance_payments_date on public.payments(paid_at,status);
create index if not exists finance_cash_date on public.cash_entries(recorded_at,status);
-- Restrict direct API writes even for service_role; RPC owner performs checked mutations.
do $$ declare t text; begin foreach t in array array['fee_types','fee_rates','invoices','payments','cash_entries'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated, service_role',t);
 execute format('grant select on public.%I to service_role',t);
 end loop; end $$;
create or replace view public.finance_invoice_balances with (security_invoker=true) as
 select i.id,i.enrollment_id,i.fee_type_id,i.billing_period,i.amount,i.due_date,i.status,i.created_at,i.void_reason,e.academic_year_id,e.class_id,e.roll,s.name as student_name,s.student_id as student_code,f.name as fee_name,f.code as fee_code,c.name as class_name,y.name as year_name,
 coalesce(p.paid,0)::numeric(12,2) as paid,
 (case when i.status='void' then 0 else i.amount-coalesce(p.paid,0) end)::numeric(12,2) as balance
 from public.invoices i join public.enrollments e on e.id=i.enrollment_id join public.students s on s.id=e.student_id join public.fee_types f on f.id=i.fee_type_id join public.classes c on c.id=e.class_id join public.academic_years y on y.id=e.academic_year_id
 left join lateral (select sum(amount) as paid from public.payments where invoice_id=i.id and status='posted') p on true;
revoke all on public.finance_invoice_balances from public,anon,authenticated,service_role;
grant select on public.finance_invoice_balances to service_role;
create or replace function public.madrasa_finance_amount(v text) returns numeric language plpgsql immutable set search_path='' as $$
begin if v is null or v !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$' or v::numeric<=0 then raise exception 'Invalid amount' using errcode='23514'; end if; return v::numeric; end $$;
create or replace function public.manage_madrasa_finance(p_actor text,p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare eid uuid; iid uuid; rid uuid; req uuid; fid uuid; yr uuid; cid uuid; amt numeric; paid numeric; remain numeric; period text; reason text; method text; ref text; due date; inv public.invoices%rowtype; pay public.payments%rowtype; cash public.cash_entries%rowtype; n int:=0; skipped int:=0; existing public.invoices%rowtype; kind text; category text; description text;
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_action='rate' then
  yr:=(p_data->>'year_id')::uuid; cid:=(p_data->>'class_id')::uuid; fid:=(p_data->>'fee_type_id')::uuid; amt:=public.madrasa_finance_amount(p_data->>'amount');
  perform 1 from public.academic_years where id=yr and status='active' for share; if not found then raise exception 'Invalid year' using errcode='23514'; end if;
  perform 1 from public.classes where id=cid and status='active' for share; if not found then raise exception 'Invalid class' using errcode='23514'; end if;
  perform 1 from public.fee_types where id=fid and status='active' for share; if not found then raise exception 'Invalid fee type' using errcode='23514'; end if;
  insert into public.fee_rates(academic_year_id,class_id,fee_type_id,amount) values(yr,cid,fid,amt) on conflict(academic_year_id,class_id,fee_type_id) do update set amount=excluded.amount,updated_at=now() returning id into rid;
 elsif p_action='invoice' then
  yr:=(p_data->>'year_id')::uuid; cid:=(p_data->>'class_id')::uuid; fid:=(p_data->>'fee_type_id')::uuid; amt:=public.madrasa_finance_amount(p_data->>'amount'); period:=trim(p_data->>'period'); due:=nullif(p_data->>'due_date','')::date;
  perform 1 from public.academic_years where id=yr and status='active' for share; if not found then raise exception 'Invalid year' using errcode='23514'; end if;
  perform 1 from public.classes where id=cid and status='active' for share; if not found then raise exception 'Invalid class' using errcode='23514'; end if;
  if not exists(select 1 from public.fee_types where id=fid and status='active') or period is null or length(period) not between 1 and 60 or jsonb_typeof(p_data->'enrollment_ids') is distinct from 'array' or jsonb_array_length(p_data->'enrollment_ids') not between 1 and 200 then raise exception 'Invalid invoice batch' using errcode='23514'; end if;
  if exists(select 1 from public.fee_types where id=fid and code in ('monthly','canteen_arrears')) and period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'Use YYYY-MM' using errcode='23514'; end if;
  if exists(select 1 from public.fee_types where id=fid and code='admission') and period<>'admission' then raise exception 'Invalid admission period' using errcode='23514'; end if;
  for eid in select distinct value::uuid from jsonb_array_elements_text(p_data->'enrollment_ids') order by 1 loop
   perform 1 from public.enrollments e join public.students s on s.id=e.student_id where e.id=eid and e.academic_year_id=yr and e.class_id=cid and e.status='active' and s.status='active' for update of e,s;
   if not found then raise exception 'Invalid enrollment' using errcode='23514'; end if;
   select * into existing from public.invoices where enrollment_id=eid and fee_type_id=fid and billing_period=period and status='open' for update;
   if found then
    if existing.status<>'open' or existing.amount<>amt or existing.due_date is distinct from due then raise exception 'Invoice conflict' using errcode='23505'; end if;
    skipped:=skipped+1;
   else
    insert into public.invoices(enrollment_id,fee_type_id,billing_period,amount,due_date) values(eid,fid,period,amt,due) returning id into rid;
    insert into public.audit_logs(actor_uid,action,target) values(p_actor,'finance.invoice',rid::text); n:=n+1;
   end if;
  end loop;
  return jsonb_build_object('created',n,'skipped',skipped);
 elsif p_action in ('payment','cash') then
  req:=(p_data->>'request_id')::uuid; if req is null then raise exception 'Missing request' using errcode='23514'; end if;
  amt:=public.madrasa_finance_amount(p_data->>'amount'); method:=p_data->>'method'; ref:=nullif(trim(p_data->>'reference'),'');
  if method is null or method not in ('cash','bank','bkash','nagad','other') or length(ref)>120 then raise exception 'Invalid method' using errcode='23514'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(req::text,0));
  if p_action='payment' then
   iid:=(p_data->>'invoice_id')::uuid;
   select * into pay from public.payments where request_id=req;
   if found then
    if pay.invoice_id is distinct from iid or pay.amount<>amt or pay.method<>method or pay.reference is distinct from ref or pay.received_by<>p_actor then raise exception 'Request conflict' using errcode='23505'; end if;
    return jsonb_build_object('id',pay.id,'receipt_number',pay.receipt_number,'duplicate',true);
   end if;
   select * into inv from public.invoices where id=iid for update;
   if not found or inv.status<>'open' then raise exception 'Invoice unavailable' using errcode='23514'; end if;
   select coalesce(sum(amount),0) into paid from public.payments where invoice_id=iid and status='posted'; remain:=inv.amount-paid-amt;
   if remain<0 then raise exception 'Overpayment' using errcode='23514'; end if;
   rid:=gen_random_uuid();
   insert into public.payments(id,invoice_id,receipt_number,amount,received_by,request_id,method,reference,balance_after) values(rid,iid,'AT-'||upper(replace(rid::text,'-','')),amt,p_actor,req,method,ref,remain);
  else
   kind:=p_data->>'kind'; category:=trim(p_data->>'category'); description:=trim(p_data->>'description');
   if kind is null or kind not in ('income','expense') or category is null or length(category) not between 1 and 100 or description is null or length(description) not between 1 and 300 then raise exception 'Invalid cash entry' using errcode='23514'; end if;
   select * into cash from public.cash_entries where request_id=req;
   if found then
    if cash.kind<>kind or cash.category<>category or cash.description<>description or cash.amount<>amt or cash.method<>method or cash.recorded_by<>p_actor then raise exception 'Request conflict' using errcode='23505'; end if;
    return jsonb_build_object('id',cash.id,'duplicate',true);
   end if;
   insert into public.cash_entries(request_id,kind,category,description,amount,method,recorded_by) values(req,kind,category,description,amt,method,p_actor) returning id into rid;
  end if;
 elsif p_action in ('void_payment','void_invoice','void_cash') then
  rid:=(p_data->>'id')::uuid; reason:=trim(p_data->>'reason'); if reason is null or length(reason) not between 3 and 300 then raise exception 'Reason required' using errcode='23514'; end if;
  if p_action='void_payment' then
   select invoice_id into iid from public.payments where id=rid;
   perform 1 from public.invoices where id=iid for update;
   update public.payments set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=rid and status='posted';
  elsif p_action='void_invoice' then
   perform 1 from public.invoices where id=rid for update;
   if exists(select 1 from public.payments where invoice_id=rid and status='posted') then raise exception 'Void posted payments first' using errcode='23514'; end if;
   update public.invoices set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=rid and status='open';
  else update public.cash_entries set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=rid and status='posted'; end if;
  if not found then raise exception 'Already void or missing' using errcode='23514'; end if;
 else raise exception 'Invalid action' using errcode='23514'; end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'finance.'||p_action,rid::text);
 return jsonb_build_object('id',rid);
end $$;
revoke all on function public.manage_madrasa_finance(text,text,jsonb),public.madrasa_finance_amount(text) from public,anon,authenticated,service_role;
grant execute on function public.manage_madrasa_finance(text,text,jsonb) to service_role;
create or replace function public.madrasa_finance_summary(p_actor text,p_from date,p_to date) returns jsonb language plpgsql security invoker set search_path='' as $$
declare billed numeric; received numeric; outstanding numeric; income numeric; expense numeric; fees numeric; start_ts timestamptz; end_ts timestamptz;
begin perform public.assert_madrasa_student_admin(p_actor); if p_from is null or p_to is null or p_to<p_from or p_to-p_from>366 then raise exception 'Invalid dates' using errcode='23514'; end if;
 start_ts:=p_from::timestamp at time zone 'Asia/Dhaka'; end_ts:=(p_to+1)::timestamp at time zone 'Asia/Dhaka';
 select coalesce(sum(amount),0),coalesce(sum(paid),0),coalesce(sum(balance),0) into billed,received,outstanding from public.finance_invoice_balances where status='open';
 select coalesce(sum(amount),0) into fees from public.payments where status='posted' and paid_at>=start_ts and paid_at<end_ts;
 select coalesce(sum(amount) filter(where kind='income'),0),coalesce(sum(amount) filter(where kind='expense'),0) into income,expense from public.cash_entries where status='posted' and recorded_at>=start_ts and recorded_at<end_ts;
 return jsonb_build_object('billed',billed,'received',received,'outstanding',outstanding,'fees',fees,'income',income,'expense',expense,'net',fees+income-expense);
end $$;
revoke all on function public.madrasa_finance_summary(text,date,date) from public,anon,authenticated,service_role;
grant execute on function public.madrasa_finance_summary(text,date,date) to service_role;
commit;
-- V4.0.1: daily canteen charges roll into existing monthly fee invoices.
begin;
alter table public.payments add column if not exists invoice_amount_at_payment numeric(12,2) check(invoice_amount_at_payment>0);
create table if not exists public.canteen_charges (
 id uuid primary key default gen_random_uuid(), request_id uuid not null unique,
 invoice_id uuid not null references public.invoices(id), amount numeric(12,2) not null check(amount>0),
 note text check(length(note)<=200), purchased_on date not null,
 recorded_at timestamptz not null default now(), recorded_by text not null references public.users(firebase_uid),
 status text not null default 'posted' check(status in ('posted','void')),
 void_reason text, voided_at timestamptz, voided_by text references public.users(firebase_uid),
 check(status<>'void' or (length(trim(coalesce(void_reason,''))) between 3 and 300 and voided_at is not null and voided_by is not null))
);
create index if not exists canteen_charge_invoice_date on public.canteen_charges(invoice_id,purchased_on desc);
alter table public.canteen_charges enable row level security;
revoke all on public.canteen_charges from public,anon,authenticated,service_role;
grant select on public.canteen_charges to service_role;
-- Student-level identity survives promotion. Only a current active enrollment accepts new charges.
create or replace view public.canteen_student_directory with (security_invoker=true) as
 select s.id as student_id,s.student_id as student_code,s.name as student_name,s.status as student_status,
 e.id as enrollment_id,e.roll,e.class_id,e.class_name,e.year_name,e.can_charge
 from public.students s left join lateral (
 select en.id,en.roll,en.class_id,c.name as class_name,y.name as year_name,
 (s.status='active' and en.status='active' and c.status='active' and y.status='active' and (now() at time zone 'Asia/Dhaka')::date between y.start_date and y.end_date) as can_charge
 from public.enrollments en join public.classes c on c.id=en.class_id join public.academic_years y on y.id=en.academic_year_id
 where en.student_id=s.id order by (s.status='active' and en.status='active' and c.status='active' and y.status='active' and (now() at time zone 'Asia/Dhaka')::date between y.start_date and y.end_date) desc,y.start_date desc,en.id limit 1
 ) e on true;
create or replace view public.canteen_monthly_balances with (security_invoker=true) as
 select e.student_id, v.billing_period as month,v.student_name,v.student_code,
 sum(v.amount)::numeric as billed,sum(v.paid)::numeric as paid,sum(v.balance)::numeric as balance
 from public.finance_invoice_balances v join public.enrollments e on e.id=v.enrollment_id
 where v.fee_code='canteen_arrears' and v.status='open' group by e.student_id,v.billing_period,v.student_name,v.student_code;
create or replace view public.canteen_student_totals with (security_invoker=true) as
 select student_id,sum(billed) as billed,sum(paid) as paid,sum(balance) as balance from public.canteen_monthly_balances group by student_id;
create or replace view public.canteen_student_invoices with (security_invoker=true) as
 select v.*,e.student_id from public.finance_invoice_balances v join public.enrollments e on e.id=v.enrollment_id where v.fee_code='canteen_arrears';
revoke all on public.canteen_student_invoices from public,anon,authenticated,service_role;
grant select on public.canteen_student_invoices to service_role;
create or replace view public.canteen_charge_history with (security_invoker=true) as
 select c.*,e.student_id,v.billing_period,v.class_name,v.roll from public.canteen_charges c join public.finance_invoice_balances v on v.id=c.invoice_id join public.enrollments e on e.id=v.enrollment_id;
revoke all on public.canteen_student_directory,public.canteen_monthly_balances,public.canteen_student_totals,public.canteen_charge_history from public,anon,authenticated,service_role;
grant select on public.canteen_student_directory,public.canteen_monthly_balances,public.canteen_student_totals,public.canteen_charge_history to service_role;
create or replace function public.manage_madrasa_canteen(p_actor text,p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare eid uuid; sid uuid; req uuid; rid uuid; fid uuid; amt numeric; paid numeric; new_total numeric; note_text text; reason text; day_bd date; period text; inv public.invoices%rowtype; charge public.canteen_charges%rowtype;
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_action='charge' then
  eid:=(p_data->>'enrollment_id')::uuid; req:=(p_data->>'request_id')::uuid; amt:=public.madrasa_finance_amount(p_data->>'amount'); note_text:=nullif(trim(p_data->>'note'),'');
  if eid is null or req is null or length(note_text)>200 then raise exception 'Invalid charge' using errcode='23514'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('canteen:'||req::text,0));
  select * into charge from public.canteen_charges where request_id=req;
  if found then
   if charge.amount<>amt or charge.note is distinct from note_text or charge.recorded_by<>p_actor or not exists(select 1 from public.invoices where id=charge.invoice_id and enrollment_id=eid) then raise exception 'Request conflict' using errcode='23505';end if;
   return jsonb_build_object('id',charge.id,'invoice_id',charge.invoice_id,'duplicate',true);
  end if;
  day_bd:=(now() at time zone 'Asia/Dhaka')::date; period:=to_char(day_bd,'YYYY-MM');
  select e.student_id into sid from public.enrollments e join public.students s on s.id=e.student_id join public.classes c on c.id=e.class_id join public.academic_years y on y.id=e.academic_year_id where e.id=eid and e.status='active' and s.status='active' and c.status='active' and y.status='active' and day_bd between y.start_date and y.end_date for update of e,s for share of c,y;
  if not found then raise exception 'No active current enrollment' using errcode='23514'; end if;
  select id into fid from public.fee_types where code='canteen_arrears' and status='active' for share;
  if not found then raise exception 'Canteen fee unavailable' using errcode='23514';end if;
  select * into inv from public.invoices where enrollment_id=eid and fee_type_id=fid and billing_period=period and status='open' for update;
  if found then update public.invoices set amount=amount+amt where id=inv.id returning * into inv;
  else insert into public.invoices(enrollment_id,fee_type_id,billing_period,amount) values(eid,fid,period,amt) returning * into inv;end if;
  insert into public.canteen_charges(request_id,invoice_id,amount,note,purchased_on,recorded_by) values(req,inv.id,amt,note_text,day_bd,p_actor) returning id into rid;
 elsif p_action='void_charge' then
  rid:=(p_data->>'id')::uuid;reason:=trim(p_data->>'reason');
  if reason is null or length(reason) not between 3 and 300 then raise exception 'Reason required' using errcode='23514';end if;
  select * into charge from public.canteen_charges where id=rid;
  if not found then raise exception 'Charge missing' using errcode='23514';end if;
  select * into inv from public.invoices where id=charge.invoice_id for update;
  select * into charge from public.canteen_charges where id=rid for update;
  if charge.status<>'posted' or inv.status<>'open' then raise exception 'Charge already void' using errcode='23514';end if;
  select coalesce(sum(amount),0) into paid from public.payments where invoice_id=inv.id and status='posted';new_total:=inv.amount-charge.amount;
  if new_total<paid then raise exception 'Correct payments first' using errcode='23514';end if;
  if new_total=0 then update public.invoices set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=inv.id;
  else update public.invoices set amount=new_total where id=inv.id;end if;
  update public.canteen_charges set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=rid;
 else raise exception 'Invalid action' using errcode='23514';end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'canteen.'||p_action,rid::text);
 return jsonb_build_object('id',rid,'invoice_id',inv.id);
end $$;
revoke all on function public.manage_madrasa_canteen(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.manage_madrasa_canteen(text,text,jsonb) to service_role;
create or replace function public.manage_madrasa_finance(p_actor text,p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare eid uuid; iid uuid; rid uuid; req uuid; fid uuid; yr uuid; cid uuid; amt numeric; paid numeric; remain numeric; period text; reason text; method text; ref text; due date; inv public.invoices%rowtype; pay public.payments%rowtype; cash public.cash_entries%rowtype; n int:=0; skipped int:=0; existing public.invoices%rowtype; kind text; category text; description text;
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_action in ('rate','invoice') and exists(select 1 from public.fee_types where id=(p_data->>'fee_type_id')::uuid and code='canteen_arrears') then raise exception 'Use canteen ledger' using errcode='23514'; end if;
 if p_action='rate' then
  yr:=(p_data->>'year_id')::uuid; cid:=(p_data->>'class_id')::uuid; fid:=(p_data->>'fee_type_id')::uuid; amt:=public.madrasa_finance_amount(p_data->>'amount');
  perform 1 from public.academic_years where id=yr and status='active' for share; if not found then raise exception 'Invalid year' using errcode='23514'; end if;
  perform 1 from public.classes where id=cid and status='active' for share; if not found then raise exception 'Invalid class' using errcode='23514'; end if;
  perform 1 from public.fee_types where id=fid and status='active' for share; if not found then raise exception 'Invalid fee type' using errcode='23514'; end if;
  insert into public.fee_rates(academic_year_id,class_id,fee_type_id,amount) values(yr,cid,fid,amt) on conflict(academic_year_id,class_id,fee_type_id) do update set amount=excluded.amount,updated_at=now() returning id into rid;
 elsif p_action='invoice' then
  yr:=(p_data->>'year_id')::uuid; cid:=(p_data->>'class_id')::uuid; fid:=(p_data->>'fee_type_id')::uuid; amt:=public.madrasa_finance_amount(p_data->>'amount'); period:=trim(p_data->>'period'); due:=nullif(p_data->>'due_date','')::date;
  perform 1 from public.academic_years where id=yr and status='active' for share; if not found then raise exception 'Invalid year' using errcode='23514'; end if;
  perform 1 from public.classes where id=cid and status='active' for share; if not found then raise exception 'Invalid class' using errcode='23514'; end if;
  if not exists(select 1 from public.fee_types where id=fid and status='active') or period is null or length(period) not between 1 and 60 or jsonb_typeof(p_data->'enrollment_ids') is distinct from 'array' or jsonb_array_length(p_data->'enrollment_ids') not between 1 and 200 then raise exception 'Invalid invoice batch' using errcode='23514'; end if;
  if exists(select 1 from public.fee_types where id=fid and code in ('monthly','canteen_arrears')) and period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'Use YYYY-MM' using errcode='23514'; end if;
  if exists(select 1 from public.fee_types where id=fid and code='admission') and period<>'admission' then raise exception 'Invalid admission period' using errcode='23514'; end if;
  for eid in select distinct value::uuid from jsonb_array_elements_text(p_data->'enrollment_ids') order by 1 loop
   perform 1 from public.enrollments e join public.students s on s.id=e.student_id where e.id=eid and e.academic_year_id=yr and e.class_id=cid and e.status='active' and s.status='active' for update of e,s;
   if not found then raise exception 'Invalid enrollment' using errcode='23514'; end if;
   select * into existing from public.invoices where enrollment_id=eid and fee_type_id=fid and billing_period=period and status='open' for update;
   if found then
    if existing.status<>'open' or existing.amount<>amt or existing.due_date is distinct from due then raise exception 'Invoice conflict' using errcode='23505'; end if;
    skipped:=skipped+1;
   else
    insert into public.invoices(enrollment_id,fee_type_id,billing_period,amount,due_date) values(eid,fid,period,amt,due) returning id into rid;
    insert into public.audit_logs(actor_uid,action,target) values(p_actor,'finance.invoice',rid::text); n:=n+1;
   end if;
  end loop;
  return jsonb_build_object('created',n,'skipped',skipped);
 elsif p_action in ('payment','cash') then
  req:=(p_data->>'request_id')::uuid; if req is null then raise exception 'Missing request' using errcode='23514'; end if;
  amt:=public.madrasa_finance_amount(p_data->>'amount'); method:=p_data->>'method'; ref:=nullif(trim(p_data->>'reference'),'');
  if method is null or method not in ('cash','bank','bkash','nagad','other') or length(ref)>120 then raise exception 'Invalid method' using errcode='23514'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(req::text,0));
  if p_action='payment' then
   iid:=(p_data->>'invoice_id')::uuid;
   select * into pay from public.payments where request_id=req;
   if found then
    if pay.invoice_id is distinct from iid or pay.amount<>amt or pay.method<>method or pay.reference is distinct from ref or pay.received_by<>p_actor then raise exception 'Request conflict' using errcode='23505'; end if;
    return jsonb_build_object('id',pay.id,'receipt_number',pay.receipt_number,'duplicate',true);
   end if;
   select * into inv from public.invoices where id=iid for update;
   if not found or inv.status<>'open' then raise exception 'Invoice unavailable' using errcode='23514'; end if;
   select coalesce(sum(amount),0) into paid from public.payments where invoice_id=iid and status='posted'; remain:=inv.amount-paid-amt;
   if remain<0 then raise exception 'Overpayment' using errcode='23514'; end if;
   rid:=gen_random_uuid();
   insert into public.payments(id,invoice_id,receipt_number,amount,received_by,request_id,method,reference,balance_after,invoice_amount_at_payment) values(rid,iid,'AT-'||upper(replace(rid::text,'-','')),amt,p_actor,req,method,ref,remain,inv.amount);
  else
   kind:=p_data->>'kind'; category:=trim(p_data->>'category'); description:=trim(p_data->>'description');
   if kind is null or kind not in ('income','expense') or category is null or length(category) not between 1 and 100 or description is null or length(description) not between 1 and 300 then raise exception 'Invalid cash entry' using errcode='23514'; end if;
   select * into cash from public.cash_entries where request_id=req;
   if found then
    if cash.kind<>kind or cash.category<>category or cash.description<>description or cash.amount<>amt or cash.method<>method or cash.recorded_by<>p_actor then raise exception 'Request conflict' using errcode='23505'; end if;
    return jsonb_build_object('id',cash.id,'duplicate',true);
   end if;
   insert into public.cash_entries(request_id,kind,category,description,amount,method,recorded_by) values(req,kind,category,description,amt,method,p_actor) returning id into rid;
  end if;
 elsif p_action in ('void_payment','void_invoice','void_cash') then
  rid:=(p_data->>'id')::uuid; reason:=trim(p_data->>'reason'); if reason is null or length(reason) not between 3 and 300 then raise exception 'Reason required' using errcode='23514'; end if;
  if p_action='void_payment' then
   select invoice_id into iid from public.payments where id=rid;
   perform 1 from public.invoices where id=iid for update;
   update public.payments set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=rid and status='posted';
  elsif p_action='void_invoice' then
   perform 1 from public.invoices where id=rid for update;
   if exists(select 1 from public.canteen_charges where invoice_id=rid) then raise exception 'Void individual canteen entries instead' using errcode='23514'; end if;
   if exists(select 1 from public.payments where invoice_id=rid and status='posted') then raise exception 'Void posted payments first' using errcode='23514'; end if;
   update public.invoices set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=rid and status='open';
  else update public.cash_entries set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=rid and status='posted'; end if;
  if not found then raise exception 'Already void or missing' using errcode='23514'; end if;
 else raise exception 'Invalid action' using errcode='23514'; end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'finance.'||p_action,rid::text);
 return jsonb_build_object('id',rid);
end $$;
revoke all on function public.manage_madrasa_finance(text,text,jsonb),public.madrasa_finance_amount(text) from public,anon,authenticated,service_role;
grant execute on function public.manage_madrasa_finance(text,text,jsonb) to service_role;

commit;

-- V4.2: server-only notices, explicit phone-bound consent and durable WhatsApp outbox.
begin;
alter table public.notices add column if not exists updated_at timestamptz not null default now();
create index if not exists notices_public_idx on public.notices(published_at desc) where status='published';
create table if not exists public.whatsapp_consents (
 student_id uuid primary key references public.students(id), phone text not null check(phone ~ '^[1-9][0-9]{7,14}$'), granted boolean not null, updated_at timestamptz not null default now(), recorded_by text not null references public.users(firebase_uid));
create table if not exists public.whatsapp_campaigns (
 id uuid primary key, actor_uid text not null references public.users(firebase_uid), kind text not null check(kind in ('notice','fee')), label text not null, created_at timestamptz not null default now());
create table if not exists public.whatsapp_outbox (
 id uuid primary key default gen_random_uuid(), campaign_id uuid not null references public.whatsapp_campaigns(id), student_id uuid not null references public.students(id), phone text not null check(phone ~ '^[1-9][0-9]{7,14}$'), message text not null, parameters jsonb not null check(jsonb_typeof(parameters)='array'), state text not null default 'queued' check(state in ('queued','sending','accepted','delivered','read','failed','unknown','skipped')), provider_id text unique, error_code text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(campaign_id,student_id));
create table if not exists public.whatsapp_delivery_events (provider_id text primary key, state text not null check(state in ('delivered','read','failed')), updated_at timestamptz not null default now());
create index if not exists whatsapp_outbox_queue on public.whatsapp_outbox(campaign_id,state,created_at,id);
do $$ declare t text; begin foreach t in array array['whatsapp_consents','whatsapp_campaigns','whatsapp_outbox','whatsapp_delivery_events'] loop execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from public,anon,authenticated,service_role',t); execute format('grant select on public.%I to service_role',t); end loop; end $$;
create or replace function public.madrasa_whatsapp_admin(p_actor text) returns void language plpgsql security definer set search_path='' as $$ begin
 if not exists(select 1 from public.users where firebase_uid=p_actor and status='active' and role in ('super_admin','admin') for share) then raise exception 'Forbidden' using errcode='42501'; end if;
end $$;
create or replace function public.madrasa_notice_write(p_actor text,p_action text,p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare n public.notices%rowtype; rid uuid; begin
 perform public.madrasa_whatsapp_admin(p_actor);
 if p_action='create' then
  if length(trim(coalesce(p_data->>'title',''))) not between 1 and 150 or length(trim(coalesce(p_data->>'body',''))) not between 1 and 4000 then raise exception 'Invalid notice' using errcode='23514'; end if;
  insert into public.notices(title,body,title_en,body_en,created_by) values(p_data->>'title',p_data->>'body',nullif(p_data->>'title_en',''),nullif(p_data->>'body_en',''),p_actor) returning id into rid;
 else
  rid:=(p_data->>'id')::uuid; select * into n from public.notices where id=rid for update;
  if not found or n.updated_at is distinct from (p_data->>'version')::timestamptz then raise exception 'Stale notice' using errcode='40001'; end if;
  if p_action='edit' and n.status<>'archived' then
   if length(trim(coalesce(p_data->>'title',''))) not between 1 and 150 or length(trim(coalesce(p_data->>'body',''))) not between 1 and 4000 then raise exception 'Invalid notice' using errcode='23514'; end if;
   update public.notices set title=p_data->>'title',body=p_data->>'body',title_en=nullif(p_data->>'title_en',''),body_en=nullif(p_data->>'body_en',''),updated_at=clock_timestamp() where id=rid;
  elsif p_action='publish' and n.status='draft' then update public.notices set status='published',published_at=now(),updated_at=clock_timestamp() where id=rid;
  elsif p_action='archive' and n.status in ('draft','published') then update public.notices set status='archived',updated_at=clock_timestamp() where id=rid;
  else raise exception 'Invalid transition' using errcode='23514'; end if;
 end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'notice_'||p_action,rid::text); return rid;
end $$;
create or replace function public.madrasa_whatsapp_consent(p_actor text,p_student uuid,p_phone text,p_granted boolean) returns void language plpgsql security definer set search_path='' as $$ begin
 perform public.madrasa_whatsapp_admin(p_actor);
 if not exists(select 1 from public.students where id=p_student and whatsapp='+'||p_phone for share) then raise exception 'Phone changed or missing' using errcode='23514'; end if;
 insert into public.whatsapp_consents(student_id,phone,granted,recorded_by) values(p_student,p_phone,p_granted,p_actor) on conflict(student_id) do update set phone=excluded.phone,granted=excluded.granted,recorded_by=excluded.recorded_by,updated_at=clock_timestamp();
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,case when p_granted then 'whatsapp_consent_granted' else 'whatsapp_consent_revoked' end,p_student::text);
end $$;
create or replace function public.madrasa_whatsapp_enqueue(p_actor text,p_id uuid,p_kind text,p_label text,p_rows jsonb) returns uuid language plpgsql security definer set search_path='' as $$ declare r jsonb; begin
 perform public.madrasa_whatsapp_admin(p_actor);
 if exists(select 1 from public.whatsapp_campaigns where id=p_id and actor_uid=p_actor) then return p_id; end if;
 if p_kind not in ('notice','fee') or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 200 then raise exception 'Invalid campaign' using errcode='23514'; end if;
 insert into public.whatsapp_campaigns(id,actor_uid,kind,label) values(p_id,p_actor,p_kind,left(p_label,200));
 for r in select value from jsonb_array_elements(p_rows) loop
  if not exists(select 1 from public.students s join public.whatsapp_consents c on c.student_id=s.id where s.id=(r->>'student_id')::uuid and s.status='active' and s.whatsapp='+'||(r->>'phone') and c.phone=r->>'phone' and c.granted) then raise exception 'Consent changed' using errcode='40001'; end if;
  insert into public.whatsapp_outbox(campaign_id,student_id,phone,message,parameters) values(p_id,(r->>'student_id')::uuid,r->>'phone',r->>'message',r->'parameters');
 end loop;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'whatsapp_campaign_created',p_id::text); return p_id;
end $$;
create or replace function public.madrasa_whatsapp_claim(p_actor text,p_campaign uuid) returns jsonb language plpgsql security definer set search_path='' as $$ declare r public.whatsapp_outbox%rowtype; k text; begin
 perform public.madrasa_whatsapp_admin(p_actor);
 select kind into k from public.whatsapp_campaigns where id=p_campaign; if not found then return null; end if;
 -- A crashed worker is uncertain, never automatically re-send.
 update public.whatsapp_outbox set state='unknown',updated_at=clock_timestamp(),error_code='worker_interrupted' where campaign_id=p_campaign and state='sending' and updated_at<now()-interval '5 minutes';
 select * into r from public.whatsapp_outbox where campaign_id=p_campaign and state='queued' order by created_at,id limit 1 for update skip locked; if not found then return null; end if;
 if not exists(select 1 from public.students s join public.whatsapp_consents c on c.student_id=s.id where s.id=r.student_id and s.status='active' and s.whatsapp='+'||r.phone and c.phone=r.phone and c.granted) then
  update public.whatsapp_outbox set state='skipped',error_code='consent_or_phone_changed',updated_at=clock_timestamp() where id=r.id; return jsonb_build_object('skipped',true);
 end if;
 update public.whatsapp_outbox set state='sending',updated_at=clock_timestamp() where id=r.id;
 return jsonb_build_object('id',r.id,'phone',r.phone,'parameters',r.parameters,'kind',k);
end $$;
create or replace function public.madrasa_whatsapp_finish(p_actor text,p_id uuid,p_state text,p_provider text,p_error text) returns void language plpgsql security definer set search_path='' as $$ begin
 perform public.madrasa_whatsapp_admin(p_actor);
 if p_provider is not null then perform pg_advisory_xact_lock(hashtextextended(p_provider,0)); end if;
 if p_state not in ('accepted','failed','unknown') or (p_state='accepted' and coalesce(p_provider,'')='') then raise exception 'Invalid state' using errcode='23514'; end if;
 update public.whatsapp_outbox set state=p_state,provider_id=p_provider,error_code=left(p_error,100),updated_at=clock_timestamp() where id=p_id and state='sending';
 if p_state='accepted' then update public.whatsapp_outbox o set state=e.state,updated_at=clock_timestamp() from public.whatsapp_delivery_events e where o.id=p_id and o.provider_id=e.provider_id and o.state='accepted'; end if;
end $$;
create or replace function public.madrasa_whatsapp_delivery(p_provider text,p_state text) returns void language plpgsql security definer set search_path='' as $$ begin
 if p_state not in ('delivered','read','failed') then return; end if;
 if p_provider is null or length(p_provider)>512 then return; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_provider,0));
 insert into public.whatsapp_delivery_events as e(provider_id,state) values(p_provider,p_state) on conflict(provider_id) do update set state=case when e.state='read' or excluded.state='read' then 'read' when e.state='delivered' or excluded.state='delivered' then 'delivered' else 'failed' end,updated_at=clock_timestamp();
 update public.whatsapp_outbox o set state=e.state,updated_at=clock_timestamp() from public.whatsapp_delivery_events e where o.provider_id=p_provider and e.provider_id=p_provider and o.state in ('accepted','delivered','read','failed');
end $$;
revoke all on function public.madrasa_whatsapp_admin(text),public.madrasa_notice_write(text,text,jsonb),public.madrasa_whatsapp_consent(text,uuid,text,boolean),public.madrasa_whatsapp_enqueue(text,uuid,text,text,jsonb),public.madrasa_whatsapp_claim(text,uuid),public.madrasa_whatsapp_finish(text,uuid,text,text,text),public.madrasa_whatsapp_delivery(text,text) from public,anon,authenticated,service_role;
grant execute on function public.madrasa_notice_write(text,text,jsonb),public.madrasa_whatsapp_consent(text,uuid,text,boolean),public.madrasa_whatsapp_enqueue(text,uuid,text,text,jsonb),public.madrasa_whatsapp_claim(text,uuid),public.madrasa_whatsapp_finish(text,uuid,text,text,text),public.madrasa_whatsapp_delivery(text,text) to service_role;
commit;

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

-- V6.0 Original result rules: immutable source seed, opt-in new exams. No historical exam is modified.
begin;
insert into public.subjects(code,name) values
('orig_3bdfce0a268d154828af','বাংলা'),
('orig_5150e9982952734c0d3c','ইংরেজি'),
('orig_e3d36925feb092b8e18d','গণিত'),
('orig_6dfaf3f867efe2edd50f','সাধারণ জ্ঞান ও ত্বরিকায় তালিম'),
('orig_62df33ba9cade87ee720','কুরআন'),
('orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('orig_c88c70d41ce8fa1eed7f','সাধারণ জ্ঞান ও তরীকায়ে তালিম'),
('orig_ac4f3deaef72b0309d71','সমাজ বিজ্ঞান'),
('orig_5115e89df19ba81e602a','কুরআন ও সাধারণ জ্ঞান'),
('orig_66d48c6b0c3008eb1d75','ত্বরিকায় তালিম'),
('orig_2f112b7c2a2c16cd3cbd','সমাজ'),
('orig_36e0edacaaed624a52ef','ভূগোল ইতিহাস'),
('orig_5be5d1f145a9a4c51f46','তরিকায় তালিম ও হাদিস'),
('orig_aa0139385839061a69c1','আরবী'),
('orig_3d68d8c23aa466ae120c','কায়দা'),
('orig_4f71e8bf8c3ce9520f46','আরবী শিক্ষা ও আমপাড়া') on conflict(code) do nothing;
insert into public.grade_scales(name,version,status) values('At-Taysir Original GPA',1,'active') on conflict(name,version) do nothing;
insert into public.grade_bands(scale_id,label,min_percent,grade_point) select s.id,b.label,b.minimum,b.points from public.grade_scales s cross join (values ('A+',80,5),('A',70,4),('A-',60,3.5),('B',50,3),('C',40,2),('D',33,1),('F',0,0)) b(label,minimum,points) where s.name='At-Taysir Original GPA' and s.version=1 on conflict(scale_id,min_percent) do nothing;
create or replace function public.original_madrasa_subjects() returns table(class_code text,subject_code text,subject_name text) language sql immutable set search_path='' as $$ values
('1','orig_3bdfce0a268d154828af','বাংলা'),
('1','orig_5150e9982952734c0d3c','ইংরেজি'),
('1','orig_e3d36925feb092b8e18d','গণিত'),
('1','orig_6dfaf3f867efe2edd50f','সাধারণ জ্ঞান ও ত্বরিকায় তালিম'),
('1','orig_62df33ba9cade87ee720','কুরআন'),
('1','orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('2','orig_3bdfce0a268d154828af','বাংলা'),
('2','orig_5150e9982952734c0d3c','ইংরেজি'),
('2','orig_e3d36925feb092b8e18d','গণিত'),
('2','orig_c88c70d41ce8fa1eed7f','সাধারণ জ্ঞান ও তরীকায়ে তালিম'),
('2','orig_62df33ba9cade87ee720','কুরআন'),
('2','orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('3','orig_3bdfce0a268d154828af','বাংলা'),
('3','orig_5150e9982952734c0d3c','ইংরেজি'),
('3','orig_e3d36925feb092b8e18d','গণিত'),
('3','orig_ac4f3deaef72b0309d71','সমাজ বিজ্ঞান'),
('3','orig_5115e89df19ba81e602a','কুরআন ও সাধারণ জ্ঞান'),
('3','orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('3','orig_66d48c6b0c3008eb1d75','ত্বরিকায় তালিম'),
('4','orig_3bdfce0a268d154828af','বাংলা'),
('4','orig_5150e9982952734c0d3c','ইংরেজি'),
('4','orig_e3d36925feb092b8e18d','গণিত'),
('4','orig_2f112b7c2a2c16cd3cbd','সমাজ'),
('4','orig_36e0edacaaed624a52ef','ভূগোল ইতিহাস'),
('4','orig_62df33ba9cade87ee720','কুরআন'),
('4','orig_5be5d1f145a9a4c51f46','তরিকায় তালিম ও হাদিস'),
('5','orig_3bdfce0a268d154828af','বাংলা'),
('5','orig_5150e9982952734c0d3c','ইংরেজি'),
('5','orig_e3d36925feb092b8e18d','গণিত'),
('5','orig_36e0edacaaed624a52ef','ভূগোল ইতিহাস'),
('5','orig_62df33ba9cade87ee720','কুরআন'),
('5','orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('5','orig_66d48c6b0c3008eb1d75','ত্বরিকায় তালিম'),
('play','orig_3bdfce0a268d154828af','বাংলা'),
('play','orig_5150e9982952734c0d3c','ইংরেজি'),
('play','orig_e3d36925feb092b8e18d','গণিত'),
('play','orig_aa0139385839061a69c1','আরবী'),
('play','orig_3d68d8c23aa466ae120c','কায়দা'),
('play','orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('play','orig_66d48c6b0c3008eb1d75','ত্বরিকায় তালিম'),
('nursery','orig_3bdfce0a268d154828af','বাংলা'),
('nursery','orig_5150e9982952734c0d3c','ইংরেজি'),
('nursery','orig_e3d36925feb092b8e18d','গণিত'),
('nursery','orig_4f71e8bf8c3ce9520f46','আরবী শিক্ষা ও আমপাড়া'),
('nursery','orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('nursery','orig_66d48c6b0c3008eb1d75','ত্বরিকায় তালিম')
$$;
revoke all on function public.original_madrasa_subjects() from public,anon,authenticated;
grant execute on function public.original_madrasa_subjects() to service_role;
create or replace function public.create_madrasa_original_exam(p_actor text,p_year uuid,p_name text) returns uuid language plpgsql security invoker set search_path='' as $$
declare eid uuid; sid uuid; begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_name is null or length(btrim(p_name)) not between 1 and 100 then raise exception 'Invalid exam name' using errcode='23514'; end if;
 perform 1 from public.academic_years where id=p_year and status='active' for share; if not found then raise exception 'Year not active' using errcode='23514'; end if;
 select id into sid from public.grade_scales where name='At-Taysir Original GPA' and version=1 and status='active';
 if sid is null or (select count(*) from public.grade_bands where scale_id=sid)<>7 or exists(select 1 from (values ('A+',80,5),('A',70,4),('A-',60,3.5),('B',50,3),('C',40,2),('D',33,1),('F',0,0)) v(label,minimum,points) where not exists(select 1 from public.grade_bands b where b.scale_id=sid and b.label=v.label and b.min_percent=v.minimum and b.grade_point=v.points)) then raise exception 'Original grade scale invalid' using errcode='23514'; end if;
 if exists(select 1 from public.original_madrasa_subjects() m where not exists(select 1 from public.subjects s where s.code=m.subject_code and s.name=m.subject_name and s.status='active')) then raise exception 'Original subjects invalid' using errcode='23514';end if;
 insert into public.exams(name,academic_year_id,grade_scale_id) values(btrim(p_name),p_year,sid) returning id into eid;
 insert into public.exam_subjects(exam_id,academic_year_id,class_id,subject_id,maximum_marks,pass_marks) select eid,p_year,c.id,s.id,100,33 from public.original_madrasa_subjects() m join public.classes c on c.code=m.class_code and c.status='active' join public.subjects s on s.code=m.subject_code where exists(select 1 from public.enrollments e join public.students st on st.id=e.student_id where e.class_id=c.id and e.academic_year_id=p_year and e.status='active' and st.status='active');
 if not found then raise exception 'No eligible original classes' using errcode='23514';end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'result_original_exam',eid::text);return eid;
end $$;
revoke all on function public.create_madrasa_original_exam(text,uuid,text) from public,anon,authenticated;
grant execute on function public.create_madrasa_original_exam(text,uuid,text) to service_role;
-- Check exact source rules when original exams transition to active or published. Existing exams unchanged.
create or replace function public.check_madrasa_original_exam() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.status not in ('active','published') or new.status=old.status or not exists(select 1 from public.grade_scales where id=new.grade_scale_id and name='At-Taysir Original GPA' and version=1) then return new;end if;
 if (select count(*) from public.grade_bands where scale_id=new.grade_scale_id)<>7 or exists(select 1 from (values ('A+',80,5),('A',70,4),('A-',60,3.5),('B',50,3),('C',40,2),('D',33,1),('F',0,0)) v(label,minimum,points) where not exists(select 1 from public.grade_bands b where b.scale_id=new.grade_scale_id and b.label=v.label and b.min_percent=v.minimum and b.grade_point=v.points)) then raise exception 'Original grade scale invalid' using errcode='23514';end if;
 if exists(select 1 from public.exam_subjects es join public.classes c on c.id=es.class_id join public.subjects s on s.id=es.subject_id where es.exam_id=new.id and (es.maximum_marks<>100 or es.pass_marks<>33 or not exists(select 1 from public.original_madrasa_subjects() m where m.class_code=c.code and m.subject_code=s.code and m.subject_name=s.name))) or exists(select 1 from (select distinct class_id from public.exam_subjects where exam_id=new.id) x join public.classes c on c.id=x.class_id join public.original_madrasa_subjects() m on m.class_code=c.code where not exists(select 1 from public.exam_subjects es join public.subjects s on s.id=es.subject_id where es.exam_id=new.id and es.class_id=x.class_id and s.code=m.subject_code and s.name=m.subject_name)) then raise exception 'Original exam subjects invalid' using errcode='23514';end if;
 return new;
end $$;
revoke all on function public.check_madrasa_original_exam() from public,anon,authenticated;
grant execute on function public.check_madrasa_original_exam() to service_role;
drop trigger if exists madrasa_original_exam_rules on public.exams;
create trigger madrasa_original_exam_rules before update of status on public.exams for each row execute function public.check_madrasa_original_exam();
commit;
-- Server-managed per-session revocation, authentication activity and read-only health checks.
begin;
create table if not exists public.auth_sessions (
 session_hash text primary key check(session_hash ~ '^[0-9a-f]{64}$'),
 firebase_uid text not null references public.users(firebase_uid),
 created_at timestamptz not null default now(), expires_at timestamptz not null,
 revoked_at timestamptz, check(expires_at>created_at));
alter table public.auth_sessions enable row level security;
revoke all on public.auth_sessions from public,anon,authenticated,service_role;
grant select,insert,update on public.auth_sessions to service_role;
create index if not exists madrasa_session_uid_idx on public.auth_sessions(firebase_uid,expires_at);
create index if not exists madrasa_audit_actor_time_idx on public.audit_logs(actor_uid,created_at desc);
create index if not exists madrasa_audit_action_time_idx on public.audit_logs(action,created_at desc);
create index if not exists madrasa_students_status_idx on public.students(status);
create index if not exists madrasa_enrollment_year_class_status_idx on public.enrollments(academic_year_id,class_id,status);
create or replace function public.open_madrasa_session(p_uid text,p_hash text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return false;end if;
 perform 1 from public.users where firebase_uid=p_uid and status='active' for share;
 if not found then return false;end if;
 insert into public.auth_sessions(session_hash,firebase_uid,expires_at) values(p_hash,p_uid,now()+interval '8 hours') on conflict do nothing;
 if found then
  insert into public.audit_logs(actor_uid,action,target) values(p_uid,'session_created',p_uid);
  return true;
 end if;
 return exists(select 1 from public.auth_sessions where session_hash=p_hash and firebase_uid=p_uid and revoked_at is null and expires_at>now());
end $$;
create or replace function public.close_madrasa_session(p_hash text) returns boolean language plpgsql security invoker set search_path='' as $$
declare uid text;begin
 update public.auth_sessions set revoked_at=now() where session_hash=p_hash and revoked_at is null and expires_at>now() returning firebase_uid into uid;
 if found then insert into public.audit_logs(actor_uid,action,target) values(uid,'session_closed',uid);end if;
 return true;
end $$;
create or replace function public.record_madrasa_denied(p_uid text,p_reason text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_reason is null or p_reason not in ('unverified_or_stale','account_denied','owner_conflict') then return false;end if;
 if not exists(select 1 from public.users where firebase_uid=p_uid) then return false;end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_uid,'session_denied_'||p_reason,p_uid);
 return true;
end $$;
create or replace function public.madrasa_release_health() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('schema_version','6.1','database',true,
 'private_sessions',not has_table_privilege('anon','public.auth_sessions','SELECT') and not has_table_privilege('authenticated','public.auth_sessions','SELECT'),
 'private_students',not has_table_privilege('anon','public.students','SELECT') and not has_table_privilege('authenticated','public.students','SELECT'),
 'private_photos',(select count(*)=2 from storage.buckets where id in ('student-photos','teacher-photos') and not public),
 'private_tables',not exists(select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('users','students','teachers','classes','academic_years','enrollments','audit_logs','subjects','grade_scales','grade_bands','exams','exam_subjects','marks','fee_types','invoices','payments','notices','hifz_progress','auth_rate_limits','exam_roster','fee_rates','cash_entries','canteen_charges','whatsapp_consents','whatsapp_campaigns','whatsapp_outbox','whatsapp_delivery_events','hifz_members','hifz_revisions','auth_sessions') and (not c.relrowsecurity or has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE'))),
 'class_count',(select count(*) from public.classes where code in ('play','nursery','1','2','3','4','5')));
$$;
revoke all on function public.open_madrasa_session(text,text),public.close_madrasa_session(text),public.record_madrasa_denied(text,text),public.madrasa_release_health() from public,anon,authenticated;
grant execute on function public.open_madrasa_session(text,text),public.close_madrasa_session(text),public.record_madrasa_denied(text,text),public.madrasa_release_health() to service_role;
commit;

begin;
create table if not exists public.canteen_products(
 id uuid primary key default gen_random_uuid(), seed text unique,
 name text not null check(length(trim(name)) between 1 and 60),
 english text check(length(english)<=60), category text not null check(length(trim(category)) between 1 and 40),
 price numeric(12,2) check(price>0), active boolean not null default false,
 revision int not null default 1, check(not active or price is not null)
);
insert into public.canteen_products(seed,name,english,category)
select en,bn,en,cat from (values
 ('Chips','চিপস','Snacks'),('Biscuits','বিস্কুট','Snacks'),('Chocolate','চকলেট','Snacks'),
 ('Cake','কেক','Snacks'),('Bread','পাউরুটি','Snacks'),('Water','পানি','Drinks'),('Juice','জুস','Drinks'),
 ('Notebook','খাতা','Stationery'),('Pen','কলম','Stationery'),('Pencil','পেন্সিল','Stationery'),
 ('Eraser','রাবার','Stationery'),('Sharpener','শার্পনার','Stationery'),('Ruler','স্কেল','Stationery')
) v(en,bn,cat) on conflict(seed) do nothing;
create table if not exists public.canteen_sales(
 request_id uuid primary key, charge_id uuid unique not null references public.canteen_charges,
 payment_id uuid unique references public.payments, student_id uuid not null references public.students,
 actor text not null references public.users(firebase_uid), payload jsonb not null, lines jsonb not null
);
create index if not exists pos_student_sales on public.canteen_sales(student_id);
create index if not exists pos_current_enrollment on public.enrollments(student_id,status,academic_year_id);
create index if not exists pos_class_roll on public.enrollments(class_id,roll) where status='active';
alter table public.canteen_products enable row level security;
alter table public.canteen_sales enable row level security;
revoke all on public.canteen_products,public.canteen_sales from public,anon,authenticated,service_role;
grant select on public.canteen_products,public.canteen_sales to service_role;

create or replace function public.canteen_pos(p_actor text,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 product public.canteen_products%rowtype; sale public.canteen_sales%rowtype;
 req uuid; sid uuid; eid uuid; pid uuid; paid numeric; total numeric:=0;
 line jsonb; qty int; price_each numeric; title text; english_name text;
 items jsonb:='[]'; charge jsonb; receipt jsonb;
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_action='product' then
  price_each:=public.madrasa_finance_amount(p_data->>'price');
  if p_data->>'id' is null then
   insert into public.canteen_products(name,english,category,price,active)
   values(trim(p_data->>'name'),nullif(trim(p_data->>'english'),''),trim(p_data->>'category'),price_each,(p_data->>'active')::boolean)
   returning * into product;
  else
   update public.canteen_products set name=trim(p_data->>'name'),english=nullif(trim(p_data->>'english'),''),
    category=trim(p_data->>'category'),price=price_each,active=(p_data->>'active')::boolean,revision=revision+1
   where id=(p_data->>'id')::uuid and revision=(p_data->>'revision')::int returning * into product;
   if not found then raise exception 'Stale product' using errcode='23514';end if;
  end if;
  insert into public.audit_logs(actor_uid,action,target) values(p_actor,'canteen.product',product.id::text);
  return to_jsonb(product);
 end if;
 req:=(p_data->>'request_id')::uuid;sid:=(p_data->>'student_id')::uuid;eid:=(p_data->>'enrollment_id')::uuid;
 if p_action is distinct from 'sale' or req is null or coalesce(jsonb_array_length(p_data->'lines'),0) not between 1 and 40 then
  raise exception 'Invalid sale' using errcode='23514';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('canteen:'||req::text,0));
 select * into sale from public.canteen_sales where request_id=req;
 if found then
  if sale.actor<>p_actor or sale.payload<>p_data then raise exception 'Request conflict' using errcode='23505';end if;
  return jsonb_build_object('id',sale.charge_id,'duplicate',true);
 end if;
 perform 1 from public.enrollments where id=eid and student_id=sid for update;
 if not found then raise exception 'Wrong student' using errcode='23514';end if;
 for line in select value from jsonb_array_elements(p_data->'lines') loop
  qty:=(line->>'qty')::int;price_each:=public.madrasa_finance_amount(line->>'price');
  pid:=(line->>'id')::uuid; title:=trim(line->>'name');english_name:=null;
  if pid is not null then
   select * into product from public.canteen_products where id=pid and active for share;
   if not found or product.price is distinct from price_each or product.revision is distinct from (line->>'revision')::int then
    raise exception 'Refresh prices' using errcode='23514';end if;
   title:=product.name;english_name:=product.english;
  end if;
  if coalesce(qty,0) not between 1 and 999 or coalesce(length(title),0) not between 1 and 60 or price_each is null then
   raise exception 'Invalid item' using errcode='23514';end if;
  total:=total+price_each*qty;
  items:=items||jsonb_build_object('id',pid,'name',title,'english',english_name,'qty',qty,'price',price_each);
 end loop;
 paid:=case when p_data->>'paid'='0' then 0 else public.madrasa_finance_amount(p_data->>'paid') end;
 if paid is null or paid>total or total is distinct from public.madrasa_finance_amount(p_data->>'total') then
  raise exception 'Invalid amount' using errcode='23514';end if;
 charge:=public.manage_madrasa_canteen(p_actor,'charge',jsonb_build_object('enrollment_id',eid,'request_id',req,'amount',total,'note',left((items->0->>'name')||' ×'||(items->0->>'qty')||case when jsonb_array_length(items)>1 then ' +'||(jsonb_array_length(items)-1) else '' end,200)));
 if charge?'duplicate' then raise exception 'Charge conflict' using errcode='23505';end if;
 if paid>0 then
  receipt:=public.manage_madrasa_finance(p_actor,'payment',jsonb_build_object('invoice_id',charge->>'invoice_id','request_id',gen_random_uuid(),'amount',paid,'method',p_data->>'method','reference',p_data->>'reference'));
 end if;
 insert into public.canteen_sales values(req,(charge->>'id')::uuid,(receipt->>'id')::uuid,sid,p_actor,p_data,items);
 return charge;
end $$;
revoke all on function public.canteen_pos(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.canteen_pos(text,text,jsonb) to service_role;
commit;

begin;
create or replace function public.collect_canteen(p_actor text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 sid uuid:=(p_data->>'student')::uuid;
 req uuid:=(p_data->>'request')::uuid;
 remaining numeric:=public.madrasa_finance_amount(p_data->>'amount');
 expected numeric:=public.madrasa_finance_amount(p_data->>'balance');
 ref text:='POS-'||req::text||'-'||remaining::text;
 previous public.payments%rowtype;
 row_due record; part numeric; first_payment boolean:=true;
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if sid is null or req is null or remaining>expected then raise exception 'Invalid collection' using errcode='23514';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(req::text,0));
 select * into previous from public.payments where request_id=req;
 if found then
  if previous.received_by<>p_actor or previous.reference is distinct from ref or not exists(select from public.canteen_student_invoices where id=previous.invoice_id and student_id=sid)
  then raise exception 'Request conflict' using errcode='23505';end if;
  return jsonb_build_object('duplicate',true);
 end if;
 perform 1 from public.students where id=sid for update;
 perform 1 from public.invoices i join public.canteen_student_invoices v on v.id=i.id where v.student_id=sid and i.status='open' order by i.id for update of i;
 if expected is distinct from (select balance from public.canteen_student_totals where student_id=sid) then raise exception 'Refresh balance' using errcode='23514';end if;
 for row_due in select id,balance from public.canteen_student_invoices where student_id=sid and status='open' and balance>0 order by billing_period,created_at,id loop
  part:=least(remaining,row_due.balance);
  perform public.manage_madrasa_finance(p_actor,'payment',jsonb_build_object('invoice_id',row_due.id,'request_id',case when first_payment then req else gen_random_uuid() end,'amount',part,'method','cash','reference',ref));
  remaining:=remaining-part;first_payment:=false;
  exit when remaining=0;
 end loop;
 if remaining<>0 then raise exception 'Allocation failed' using errcode='23514';end if;
 return jsonb_build_object('duplicate',false);
end $$;
revoke all on function public.collect_canteen(text,jsonb) from public,anon,authenticated;
grant execute on function public.collect_canteen(text,jsonb) to service_role;
commit;

begin;
set local lock_timeout='5s';
lock table public.students in share row exclusive mode;

-- Keep reservations even if a student is later removed. No FK cascade.
create schema if not exists madrasa_private;
create table if not exists madrasa_private.student_numbers(
 student_uuid uuid primary key, number bigint unique not null check(number>0),
 previous_code text
);
revoke all on madrasa_private.student_numbers from public,anon,authenticated,service_role;
alter table madrasa_private.student_numbers enable row level security;

-- Preserve any pre-existing canonical short codes.
insert into madrasa_private.student_numbers(student_uuid,number,previous_code)
select id,substring(student_id from 4)::bigint,student_id from public.students s
where student_id ~ '^ST-([0-9]{4}|[1-9][0-9]{4,})$' and student_id<>'ST-0000'
and not exists(select from madrasa_private.student_numbers where student_uuid=s.id);

insert into madrasa_private.student_numbers(student_uuid,number,previous_code)
select id,(select coalesce(max(number),0) from madrasa_private.student_numbers)
 + row_number() over(order by s.created_at,s.id),student_id
from public.students s where not exists(select from madrasa_private.student_numbers where student_uuid=s.id);

update public.students s set student_id='ST-'||lpad(n.number::text,greatest(4,length(n.number::text)),'0')
from madrasa_private.student_numbers n where n.student_uuid=s.id
and s.student_id is distinct from 'ST-'||lpad(n.number::text,greatest(4,length(n.number::text)),'0');

create or replace function madrasa_private.assign_student_number()
returns trigger language plpgsql security definer set search_path='' as $$
declare n bigint;
begin
 if tg_op='UPDATE' then
  if new.student_id is distinct from old.student_id or new.id is distinct from old.id then
   raise exception 'Student identifiers are immutable' using errcode='23514';
  end if;
  return new;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(534912,32);
 insert into madrasa_private.student_numbers(student_uuid,number)
 select new.id,coalesce(max(number),0)+1 from madrasa_private.student_numbers returning number into n;
 new.student_id:='ST-'||lpad(n::text,greatest(4,length(n::text)),'0');
 return new;
end $$;
revoke all on function madrasa_private.assign_student_number() from public,anon,authenticated,service_role;
create or replace trigger assign_madrasa_student_number before insert or update of student_id,id on public.students
for each row execute function madrasa_private.assign_student_number();
commit;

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

-- Additive extension of 015. No existing ledger entries are rewritten.
begin;
set local lock_timeout='5s';
create schema if not exists madrasa_private;
create table if not exists madrasa_private.salary_bills (
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null references public.teachers(id),
 period date not null check(extract(day from period)=1),
 amount numeric(12,2) not null check(amount>0),
 actor text not null references public.users(firebase_uid),
 created_at timestamptz not null default now(), unique(teacher_id,period)
);
-- The cash row remains the only source of paid amounts, dates and void status.
create table if not exists madrasa_private.cash_links (
 cash_id uuid primary key references public.cash_entries(id),
 salary_id uuid references madrasa_private.salary_bills(id),
 fund text check(length(trim(fund)) between 1 and 80),
 check(num_nonnulls(salary_id,fund)=1)
);
create index if not exists cash_salary_idx on madrasa_private.cash_links(salary_id);
alter table madrasa_private.salary_bills enable row level security;
alter table madrasa_private.cash_links enable row level security;
revoke all on madrasa_private.salary_bills,madrasa_private.cash_links from public,anon,authenticated,service_role;

create or replace function madrasa_private.cashbook_report(p_actor text,p_data jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
 start_day date; end_day date; lo timestamptz; hi timestamptz;
 opening numeric; summary jsonb; details jsonb; funds jsonb; salaries jsonb; staff jsonb;
begin
  start_day:=(p_data->>'from')::date; end_day:=(p_data->>'to')::date;
  summary:=public.madrasa_finance_summary(p_actor,start_day,end_day);
  lo:=start_day::timestamp at time zone 'Asia/Dhaka';
  hi:=(end_day+1)::timestamp at time zone 'Asia/Dhaka';
  select coalesce((select sum(amount) from public.payments where status='posted' and paid_at<lo),0)
   +coalesce((select sum(case kind when 'income' then amount else -amount end)
      from public.cash_entries where status='posted' and recorded_at<lo),0) into opening;
  select jsonb_agg(to_jsonb(g) order by kind,category) into details from (
   select 'fees' as kind,i.fee_name as category,sum(p.amount) as total from public.payments p
   join public.finance_invoice_balances i on i.id=p.invoice_id
   where p.status='posted' and p.paid_at>=lo and p.paid_at<hi group by i.fee_name
   union all
   select c.kind,c.category,sum(c.amount) from public.cash_entries c
   where c.status='posted' and c.recorded_at>=lo and c.recorded_at<hi group by c.kind,c.category
  ) g;
  select jsonb_agg(to_jsonb(f) order by fund) into funds from (
   select fund,coalesce(sum(delta) filter(where recorded_at<lo),0) as opening,
    coalesce(sum(delta) filter(where recorded_at>=lo and recorded_at<hi and delta>0),0) as income,
    coalesce(-sum(delta) filter(where recorded_at>=lo and recorded_at<hi and delta<0),0) as expense,
    coalesce(sum(delta) filter(where recorded_at<hi),0) as closing
   from (select l.fund,c.recorded_at,case c.kind when 'income' then c.amount else -c.amount end delta
   from madrasa_private.cash_links l join public.cash_entries c on c.id=l.cash_id
   where l.fund is not null and c.status='posted') movements group by fund
  ) f;
  select jsonb_agg(jsonb_build_object('id',id,'name',name,'designation',designation) order by name,id)
    into staff from public.teachers where status='active';
  select jsonb_agg(to_jsonb(s) order by period desc,name) into salaries from (
   select b.id,b.teacher_id,t.name,b.period,b.amount,b.amount-coalesce(sum(c.amount),0) as due,
    coalesce(jsonb_agg(jsonb_build_object('id',c.id,'amount',c.amount,'method',c.method,
      'date',to_char(c.recorded_at at time zone 'Asia/Dhaka','YYYY-MM-DD HH24:MI')) order by c.recorded_at,c.id)
      filter(where c.id is not null),'[]') as payments
   from madrasa_private.salary_bills b join public.teachers t on t.id=b.teacher_id
   left join madrasa_private.cash_links l on l.salary_id=b.id
   left join public.cash_entries c on c.id=l.cash_id and c.status='posted'
   group by b.id,t.name
  ) s;
  return summary||jsonb_build_object('opening',opening,'closing',opening+(summary->>'net')::numeric,
   'totalIncome',(summary->>'fees')::numeric+(summary->>'income')::numeric,
   'details',coalesce(details,'[]'),'funds',coalesce(funds,'[]'),'staff',coalesce(staff,'[]'),'salaries',coalesce(salaries,'[]'));
end $$;
revoke all on function madrasa_private.cashbook_report(text,jsonb) from public,anon,authenticated,service_role;

create or replace function public.madrasa_cashbook(p_actor text,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 start_day date;
 bill madrasa_private.salary_bills%rowtype; tid uuid; amount_due numeric; paid numeric;
 target uuid; prior uuid; label text; payload jsonb; response jsonb; req uuid;
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_action='report' then
  return madrasa_private.cashbook_report(p_actor,p_data);
 elsif p_action='salary' then
  tid:=(p_data->>'teacher')::uuid;
  start_day:=((p_data->>'month')||'-01')::date;
  amount_due:=public.madrasa_finance_amount(p_data->>'amount');
  if start_day is null or not exists(select 1 from public.teachers where id=tid and status='active')
   then raise exception 'Invalid salary' using errcode='23514'; end if;
  insert into madrasa_private.salary_bills(teacher_id,period,amount,actor) values(tid,start_day,amount_due,p_actor)
   on conflict(teacher_id,period) do nothing returning id into target;
  if target is null then
   select id into target from madrasa_private.salary_bills where teacher_id=tid and period=start_day and amount=amount_due;
   if target is null then raise exception 'Salary already set' using errcode='23505'; end if;
  else
   insert into public.audit_logs(actor_uid,action,target) values(p_actor,'finance.salary',target::text);
  end if;
  return jsonb_build_object('id',target);
 elsif p_action in ('salary_payment','fund') then
  req:=(p_data->>'request_id')::uuid;
  perform pg_advisory_xact_lock(hashtextextended(req::text,0));
  select id into prior from public.cash_entries where request_id=req;
  if p_action='salary_payment' then
   select * into bill from madrasa_private.salary_bills where id=(p_data->>'salary')::uuid for update;
   if not found then raise exception 'Unknown salary' using errcode='23514'; end if;
   select coalesce(sum(c.amount),0) into paid from madrasa_private.cash_links l join public.cash_entries c on c.id=l.cash_id
    where l.salary_id=bill.id and c.status='posted';
   if prior is null and (paid+public.madrasa_finance_amount(p_data->>'amount')>bill.amount
    or public.madrasa_finance_amount(p_data->>'expected_due')<>bill.amount-paid)
    then raise exception 'Overpayment' using errcode='23514'; end if;
   payload:=p_data||jsonb_build_object('kind','expense','category','Teacher salary','description',
    (select left(name,200) from public.teachers where id=bill.teacher_id)||' · '||to_char(bill.period,'YYYY-MM'));
  else
   label:=nullif(trim(p_data->>'fund'),'');
   if label is null or length(label)>80 then raise exception 'Invalid fund' using errcode='23514'; end if;
   payload:=p_data;
  end if;
  response:=public.manage_madrasa_finance(p_actor,'cash',payload);
  target:=(response->>'id')::uuid;
  if response->>'duplicate'='true' then
   if not exists(select 1 from madrasa_private.cash_links where cash_id=target and salary_id is not distinct from bill.id and fund is not distinct from label)
    then raise exception 'Conflicting request' using errcode='23505'; end if;
  else
   insert into madrasa_private.cash_links(cash_id,salary_id,fund) values(target,bill.id,label);
  end if;
  return response;
 end if;
 raise exception 'Unknown action' using errcode='23514';
end $$;
revoke all on function public.madrasa_cashbook(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.madrasa_cashbook(text,text,jsonb) to service_role;
commit;

-- Additive. Existing admissions keep a null blood group.
begin;
set local lock_timeout='5s';
alter table public.students add column if not exists blood_group text
 check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-'));

create table if not exists public.institution_settings (
 singleton boolean primary key default true check(singleton),
 head_mobile text check (head_mobile ~ '^[+]8801[3-9][0-9]{8}$'),
 version uuid not null default gen_random_uuid(),
 updated_by text not null references public.users(firebase_uid),
 updated_at timestamptz not null default now()
);
alter table public.institution_settings enable row level security;
revoke all on public.institution_settings from public,anon,authenticated,service_role;
grant select on public.institution_settings to service_role;

-- Reuse all enrollment, ID allocation, version checks and auditing in the student RPC.
create or replace function public.save_student_admission(p_actor text,p_id uuid,p_version timestamptz,p_data jsonb,p_enrollment jsonb,p_enrollment_id uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare sid uuid;
begin
 sid:=public.save_madrasa_student(p_actor,p_id,p_version,p_data,p_enrollment,p_enrollment_id);
 if p_data ? 'blood_group' then
  update public.students set blood_group=p_data->>'blood_group' where id=sid
   and blood_group is distinct from (p_data->>'blood_group');
 end if;
 return sid;
end $$;

create or replace function public.save_institution_settings(p_actor text,p_mobile text,p_version uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare next_version uuid:=gen_random_uuid();
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_version is null then
  insert into public.institution_settings(head_mobile,updated_by,version)
   values(p_mobile,p_actor,next_version) on conflict do nothing;
 else
  update public.institution_settings set head_mobile=p_mobile,updated_by=p_actor,updated_at=clock_timestamp(),version=next_version
   where singleton and version=p_version;
 end if;
 if not found then raise exception 'Settings changed' using errcode='40001'; end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'institution.contact','institution');
 return next_version;
end $$;
revoke all on function public.save_student_admission(text,uuid,timestamptz,jsonb,jsonb,uuid),public.save_institution_settings(text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.save_student_admission(text,uuid,timestamptz,jsonb,jsonb,uuid),public.save_institution_settings(text,text,uuid) to service_role;
notify pgrst,'reload schema';
commit;

-- V6.2: fail closed on missing application relations and exposed views/RPCs.
-- No student or financial records are modified.
begin;
create or replace function public.madrasa_release_health() returns jsonb language sql stable security invoker set search_path='' as $$
 with expected_tables(name) as (select unnest(array['institution_settings','mark_corrections','academic_years','audit_logs','auth_rate_limits','auth_sessions','canteen_products','canteen_sales','canteen_charges','cash_entries','classes','enrollments','exam_roster','exam_subjects','exams','fee_rates','fee_types','grade_bands','grade_scales','hifz_members','hifz_progress','hifz_revisions','invoices','marks','notices','payments','students','subjects','teachers','users','whatsapp_campaigns','whatsapp_consents','whatsapp_delivery_events','whatsapp_outbox']::text[])),
 expected_views(name) as (select unnest(array['canteen_charge_history','canteen_monthly_balances','canteen_student_directory','canteen_student_invoices','canteen_student_totals','finance_invoice_balances','hifz_directory','hifz_history']::text[])),
 expected_functions(name) as (select unnest(array['save_student_admission','save_institution_settings','correct_published_mark','approve_madrasa_user','assert_madrasa_student_admin','change_madrasa_account_status','check_madrasa_original_exam','close_madrasa_session','consume_madrasa_rate_limit','create_madrasa_original_exam','create_madrasa_year','log_madrasa_user_creation','madrasa_finance_amount','madrasa_cashbook','madrasa_finance_summary','madrasa_notice_write','madrasa_release_health','madrasa_whatsapp_admin','madrasa_whatsapp_claim','madrasa_whatsapp_consent','madrasa_whatsapp_delivery','madrasa_whatsapp_enqueue','madrasa_whatsapp_finish','collect_canteen','canteen_pos','manage_madrasa_canteen','manage_madrasa_finance','manage_madrasa_hifz','manage_madrasa_results','open_madrasa_session','original_madrasa_subjects','promote_madrasa_class','protect_exam_maximum','protect_madrasa_exam_roster','record_madrasa_denied','record_madrasa_login','save_madrasa_academic','save_madrasa_marks','save_madrasa_student','set_madrasa_student_photo','set_madrasa_teacher_photo','validate_madrasa_marks']::text[])),
 relations as (select c.oid,c.relname,c.relkind,c.relrowsecurity,c.reloptions from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='public'),
 routines as (select p.oid,p.proname from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public'),
 table_checks as (select not exists(select 1 from expected_tables e left join relations r on r.relname=e.name and r.relkind in ('r','p') where r.oid is null or not r.relrowsecurity or has_table_privilege('anon',r.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_table_privilege('authenticated',r.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) as ok),
 view_checks as (select not exists(select 1 from expected_views e left join relations r on r.relname=e.name and r.relkind='v' where r.oid is null or not coalesce('security_invoker=true'=any(r.reloptions),false) or has_table_privilege('anon',r.oid,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated',r.oid,'SELECT,INSERT,UPDATE,DELETE')) as ok),
 rpc_checks as (select not exists(select 1 from expected_functions e where not exists(select 1 from routines r where r.proname=e.name)) and not exists(select 1 from routines r join expected_functions e on e.name=r.proname where has_function_privilege('anon',r.oid,'EXECUTE') or has_function_privilege('authenticated',r.oid,'EXECUTE')) as ok)
 select jsonb_build_object('schema_version','6.2','database',true,
 'result_corrections',coalesce(
   has_function_privilege('service_role',to_regprocedure('public.correct_published_mark(text,uuid,uuid,integer,jsonb,text)'),'EXECUTE')
   and has_table_privilege('service_role',to_regclass('public.mark_corrections'),'SELECT')
   and has_table_privilege('service_role',to_regclass('public.mark_corrections'),'INSERT')
   and not has_table_privilege('service_role',to_regclass('public.mark_corrections'),'UPDATE,DELETE,TRUNCATE'),false),
 'private_sessions',not has_table_privilege('anon','public.auth_sessions','SELECT') and not has_table_privilege('authenticated','public.auth_sessions','SELECT'),
 'private_students',not has_table_privilege('anon','public.students','SELECT') and not has_table_privilege('authenticated','public.students','SELECT'),
 'private_photos',(select count(*)=2 from storage.buckets where id in ('student-photos','teacher-photos') and not public),
 'private_tables',(select ok from table_checks),'private_views',(select ok from view_checks),'private_rpcs',(select ok from rpc_checks),
 'ledger_protected',not has_table_privilege('service_role','public.payments','INSERT,UPDATE,DELETE,TRUNCATE') and not has_table_privilege('service_role','public.invoices','INSERT,UPDATE,DELETE,TRUNCATE') and not has_table_privilege('service_role','public.audit_logs','UPDATE,DELETE,TRUNCATE'),
 'class_count',(select count(*) from public.classes where code in ('play','nursery','1','2','3','4','5')));
$$;
revoke all on function public.madrasa_release_health() from public,anon,authenticated;
grant execute on function public.madrasa_release_health() to service_role;
commit;
