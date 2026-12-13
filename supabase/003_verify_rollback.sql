-- Optional smoke test after migrations. Does not persist test records.
begin;
do $$
declare owner_uid text := 'test-owner-' || gen_random_uuid();
        admin_uid text := 'test-admin-' || gen_random_uuid();
        second_uid text := 'test-admin-' || gen_random_uuid();
        t text;
begin
  foreach t in array array['users','students','teachers','classes','academic_years','enrollments','audit_logs'] loop
    if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relrowsecurity) then raise exception 'RLS not enabled: %',t; end if;
    if has_table_privilege('anon',format('public.%I',t),'SELECT') or has_table_privilege('authenticated',format('public.%I',t),'SELECT') then raise exception 'Unexpected browser access: %',t; end if;
  end loop;
  if has_function_privilege('anon','public.approve_madrasa_user(text,text,text)','EXECUTE') or has_function_privilege('authenticated','public.approve_madrasa_user(text,text,text)','EXECUTE') then raise exception 'Unexpected approval RPC permission'; end if;
  if (select count(*) from public.classes where code in ('play','nursery','1','2','3','4','5'))<>7 then raise exception 'Missing class seeds'; end if;
  -- Skip synthetic account test if production owner or admin already exists.
  if exists(select 1 from public.users where role in ('super_admin','admin') and status='active') then raise notice 'Existing active admin: synthetic approval test skipped'; return; end if;
  insert into public.users(firebase_uid,email,role,status) values(owner_uid,owner_uid||'@example.invalid','super_admin','active'),(admin_uid,admin_uid||'@example.invalid','admin','pending'),(second_uid,second_uid||'@example.invalid','admin','pending');
  if public.approve_madrasa_user(admin_uid,second_uid,'admin') then raise exception 'Unauthorized approval succeeded'; end if;
  if not public.approve_madrasa_user(owner_uid,admin_uid,'admin') then raise exception 'Owner approval failed'; end if;
  if not exists(select 1 from public.audit_logs where actor_uid=owner_uid and action='registration_approved' and target=admin_uid) then raise exception 'Approval audit missing'; end if;
  begin
    perform public.approve_madrasa_user(owner_uid,second_uid,'admin');
    raise exception 'Second admin was unexpectedly approved';
  exception when unique_violation then null;
  end;
end $$;
rollback;
