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
