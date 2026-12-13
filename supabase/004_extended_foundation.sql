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
