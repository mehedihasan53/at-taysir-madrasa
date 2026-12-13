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
