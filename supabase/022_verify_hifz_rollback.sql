-- STAGING ONLY. Synthetic test records; no changes retained. No external requests.
begin;
do $$ declare actor text:='verify-hifz-admin-'||gen_random_uuid()::text; teacher text:='verify-hifz-teacher-'||gen_random_uuid()::text; pending text:='verify-hifz-pending-'||gen_random_uuid()::text; sid uuid; eid uuid; cid uuid; yid uuid; rid uuid; ver timestamptz; mver timestamptz; d date:=(now() at time zone 'Asia/Dhaka')::date; payload jsonb; begin
 if exists(select 1 from public.users where role='admin' and status='active') then raise exception 'Use staging with no active ordinary Admin'; end if;
 if has_table_privilege('anon','public.hifz_progress','SELECT') or has_table_privilege('authenticated','public.hifz_history','SELECT') or has_table_privilege('service_role','public.hifz_progress','INSERT') or has_function_privilege('authenticated','public.manage_madrasa_hifz(text,text,jsonb)','EXECUTE') then raise exception 'Unexpected Hifz access'; end if;
 insert into public.users(firebase_uid,email,role,status) values(actor,actor||'@example.invalid','admin','active'),(teacher,teacher||'@example.invalid','teacher','active'),(pending,pending||'@example.invalid','teacher','pending');
 insert into public.students(student_id,name,birth_date,father,mother,guardian_phone,address,admission_date,status) values('TEST-'||gen_random_uuid()::text,'Synthetic',d-3650,'Test','Test','+8801700000000','Test',d-100,'active') returning id into sid;
 insert into public.classes(code,name,sort_order) values('TEST-'||gen_random_uuid()::text,'Synthetic',99999) returning id into cid;
 -- Reuse existing active year containing today if possible, to avoid overlap constraints.
 select id into yid from public.academic_years where status='active' and d between start_date and end_date limit 1;
 if yid is null then insert into public.academic_years(name,start_date,end_date) values('TEST-'||gen_random_uuid()::text,d,d) returning id into yid; end if;
 insert into public.enrollments(student_id,class_id,academic_year_id,roll) values(sid,cid,yid,1) returning id into eid;
 payload:=jsonb_build_object('enrollment_id',eid,'recorded_on',d,'version',null,'details',jsonb_build_object('sabak','Test lesson','sabki','','amukhta','','notes',''));
 begin perform public.manage_madrasa_hifz(teacher,'membership',jsonb_build_object('student_id',sid,'enabled',true,'version',null));raise exception 'Teacher membership allowed';exception when insufficient_privilege then null;end;
 begin perform public.manage_madrasa_hifz(teacher,'save',payload);raise exception 'Nonmember write allowed';exception when check_violation then null;end;
 perform public.manage_madrasa_hifz(actor,'membership',jsonb_build_object('student_id',sid,'enabled',true,'version',null));
 begin perform public.manage_madrasa_hifz(pending,'save',payload);raise exception 'Pending teacher write allowed';exception when insufficient_privilege then null;end;
 begin perform public.manage_madrasa_hifz(teacher,'save',payload||jsonb_build_object('recorded_on',d+1));raise exception 'Future date allowed';exception when check_violation then null;end;
 rid:=public.manage_madrasa_hifz(teacher,'save',payload);
 select updated_at into ver from public.hifz_progress where id=rid;
 begin perform public.manage_madrasa_hifz(teacher,'save',payload);raise exception 'Stale duplicate allowed';exception when serialization_failure then null;end;
 perform public.manage_madrasa_hifz(teacher,'save',payload||jsonb_build_object('version',ver,'details',jsonb_build_object('sabak','Corrected','sabki','','amukhta','','notes','')));
 if not exists(select 1 from public.hifz_revisions where progress_id=rid and previous_details->>'sabak'='Test lesson') then raise exception 'Revision missing'; end if;
 select updated_at into ver from public.hifz_progress where id=rid;
 begin perform public.manage_madrasa_hifz(teacher,'archive',jsonb_build_object('id',rid,'version',ver,'reason','Test'));raise exception 'Teacher archive allowed';exception when insufficient_privilege then null;end;
 perform public.manage_madrasa_hifz(actor,'archive',jsonb_build_object('id',rid,'version',ver,'reason','Test'));
 if not exists(select 1 from public.hifz_progress where id=rid and status='inactive' and archive_reason='Test') then raise exception 'Archive history missing';end if;
 perform public.manage_madrasa_hifz(teacher,'save',payload);
 select updated_at into mver from public.hifz_members where student_id=sid;
 perform public.manage_madrasa_hifz(actor,'membership',jsonb_build_object('student_id',sid,'enabled',false,'version',mver));
 begin perform public.manage_madrasa_hifz(teacher,'save',payload);raise exception 'Inactive member write allowed';exception when check_violation then null;end;
 if (select count(*) from public.hifz_history where student_id=sid)<>2 then raise exception 'History lost';end if;
 if not exists(select 1 from public.audit_logs where target=rid::text and action='hifz_record_archived') then raise exception 'Audit missing';end if;
 raise notice 'Hifz rollback assertions passed';
end $$;
rollback;
