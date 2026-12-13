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
