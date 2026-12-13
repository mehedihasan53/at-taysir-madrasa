-- Optional; run after 001,002,004,005. All test records rolled back.
begin;
do $$
declare t text; bucket text:='test:'||gen_random_uuid(); owner_uid text:='test-owner-'||gen_random_uuid(); teacher_uid text:='test-teacher-'||gen_random_uuid(); begin
 foreach t in array array['users','students','teachers','classes','academic_years','enrollments','audit_logs','subjects','grade_scales','grade_bands','exams','exam_subjects','marks','fee_types','invoices','payments','notices','hifz_progress','auth_rate_limits'] loop
  if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relrowsecurity) then raise exception 'Missing RLS: %',t; end if;
  if has_table_privilege('anon',format('public.%I',t),'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated',format('public.%I',t),'SELECT,INSERT,UPDATE,DELETE') then raise exception 'Unexpected browser access: %',t; end if;
 end loop;
 if has_table_privilege('service_role','public.payments','INSERT,UPDATE,DELETE') then raise exception 'Finance writes unexpectedly enabled'; end if;
 if has_table_privilege('service_role','public.audit_logs','UPDATE,DELETE') then raise exception 'Audit log is mutable'; end if;
 if has_function_privilege('anon','public.change_madrasa_account_status(text,text,text)','EXECUTE') or has_function_privilege('authenticated','public.consume_madrasa_rate_limit(text,integer,integer)','EXECUTE') then raise exception 'Unexpected RPC access'; end if;
 if not public.consume_madrasa_rate_limit(bucket,2,60) then raise exception 'First rate request failed'; end if;
 if not public.consume_madrasa_rate_limit(bucket,2,60) then raise exception 'Second rate request failed'; end if;
 if public.consume_madrasa_rate_limit(bucket,2,60) then raise exception 'Rate limit failed'; end if;
 if not exists(select 1 from storage.buckets where id='student-photos' and not public) then raise exception 'Missing private photo bucket'; end if;
 if (select count(*) from public.fee_types where code in ('admission','monthly','exam','canteen_arrears'))<>4 then raise exception 'Missing fee seed'; end if;
 if exists(select 1 from public.users where role='super_admin' and status='active') then raise notice 'Existing owner: synthetic account tests skipped'; return; end if;
 insert into public.users(firebase_uid,email,role,status) values(owner_uid,owner_uid||'@example.invalid','super_admin','active'),(teacher_uid,teacher_uid||'@example.invalid','teacher','pending');
 if public.change_madrasa_account_status(teacher_uid,owner_uid,'deactivate') then raise exception 'Teacher privilege escalation'; end if;
 if not public.approve_madrasa_user(owner_uid,teacher_uid,'teacher') then raise exception 'Approval failed'; end if;
 if not public.record_madrasa_login(teacher_uid) then raise exception 'Login log failed'; end if;
 if not public.change_madrasa_account_status(owner_uid,teacher_uid,'deactivate') then raise exception 'Deactivation failed'; end if;
 if public.record_madrasa_login(teacher_uid) then raise exception 'Inactive user accepted'; end if;
 if public.change_madrasa_account_status(owner_uid,owner_uid,'deactivate') then raise exception 'Owner deactivated'; end if;
end $$;
rollback;
