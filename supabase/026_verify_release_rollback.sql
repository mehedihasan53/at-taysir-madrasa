-- STAGING ONLY. Creates synthetic records then rolls back. Does not use real users.
begin;
do $$ declare uid text:='release-test-'||gen_random_uuid()::text; h text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''); begin
 insert into public.users(firebase_uid,email,role,status) values(uid,uid||'@example.invalid','teacher','active');
 if not public.open_madrasa_session(uid,h) then raise exception 'Session creation failed';end if;
 if not public.open_madrasa_session(uid,h) then raise exception 'Session retry failed';end if;
 if (select count(*) from public.audit_logs where actor_uid=uid and action='session_created')<>1 then raise exception 'Duplicate login log';end if;
 if not public.record_madrasa_denied(uid,'account_denied') then raise exception 'Denied log missing';end if;
 if public.record_madrasa_denied(uid,'arbitrary') then raise exception 'Invalid reason accepted';end if;
 if not public.close_madrasa_session(h) or not public.close_madrasa_session(h) then raise exception 'Logout failed';end if;
 if public.open_madrasa_session(uid,h) then raise exception 'Revoked cookie reopened';end if;
 if (select count(*) from public.audit_logs where actor_uid=uid and action='session_closed')<>1 then raise exception 'Duplicate logout log';end if;
 if has_table_privilege('anon','public.auth_sessions','SELECT') or has_table_privilege('authenticated','public.auth_sessions','SELECT') or has_function_privilege('anon','public.open_madrasa_session(text,text)','EXECUTE') then raise exception 'Session data exposed';end if;
 if not (public.madrasa_release_health()->>'private_tables')::boolean then raise exception 'Unexpected table privilege or RLS configuration';end if;
 raise notice 'Release session assertions passed';
end $$;
rollback;
