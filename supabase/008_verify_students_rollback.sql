-- Optional synthetic integration test. Run after 007. All writes rolled back.
begin;
do $$
declare actor text; teacher text:='test-teacher-'||gen_random_uuid(); y1 uuid; y2 uuid; c1 uuid; c2 uuid; sid uuid; e1 uuid; ver timestamptz; payload jsonb; enroll jsonb; roll_no integer:=1; before_count bigint; begin
 if has_function_privilege('anon','public.save_madrasa_student(text,uuid,timestamptz,jsonb,jsonb,uuid)','EXECUTE') or has_function_privilege('authenticated','public.set_madrasa_student_photo(text,uuid,timestamptz,text)','EXECUTE') then raise exception 'Browser RPC privilege'; end if;
 select firebase_uid into actor from public.users where status='active' and role in ('admin','super_admin') limit 1;
 if actor is null then actor:='test-admin-'||gen_random_uuid();insert into public.users(firebase_uid,email,role,status) values(actor,actor||'@example.invalid','admin','active');end if;
 insert into public.users(firebase_uid,email,role,status) values(teacher,teacher||'@example.invalid','teacher','active');
 select id into strict c1 from public.classes where code='play' and status='active';select id into strict c2 from public.classes where code='nursery' and status='active';
 y1:=public.create_madrasa_year(actor,jsonb_build_object('name','t-'||gen_random_uuid(),'start_date','2090-01-01','end_date','2090-12-31'));
 y2:=public.create_madrasa_year(actor,jsonb_build_object('name','t-'||gen_random_uuid(),'start_date','2091-01-01','end_date','2091-12-31'));
 payload:='{"name":"Synthetic test","father":"Test","mother":"Test","guardian_phone":"+8801712345678","address":"Test only","birth_date":"2018-01-01","admission_date":"2026-01-01","status":"active"}'::jsonb;
 enroll:=jsonb_build_object('class_id',c1,'academic_year_id',y1,'roll',roll_no);
 begin perform public.save_madrasa_student(teacher,null,null,payload,enroll,null);raise exception 'Teacher write accepted';exception when insufficient_privilege then null;end;
 sid:=public.save_madrasa_student(actor,null,null,payload,enroll,null);
 select id into strict e1 from public.enrollments where student_id=sid and academic_year_id=y1;
 select updated_at into strict ver from public.students where id=sid;
 select count(*) into before_count from public.students;
 begin perform public.save_madrasa_student(actor,null,null,payload,enroll,null);raise exception 'Duplicate roll accepted';exception when unique_violation then null;end;
 if (select count(*) from public.students)<>before_count then raise exception 'Atomic rollback failed';end if;
 perform public.save_madrasa_student(actor,sid,ver,payload||'{"name":"Synthetic edited"}'::jsonb,enroll||jsonb_build_object('roll',2),e1);
 begin perform public.save_madrasa_student(actor,sid,ver,payload,null,null);raise exception 'Stale version accepted';exception when serialization_failure then null;end;
 select updated_at into ver from public.students where id=sid;
 perform public.save_madrasa_student(actor,sid,ver,null,jsonb_build_object('class_id',c2,'academic_year_id',y2,'roll',1),null);
 if (select count(*) from public.enrollments where student_id=sid)<>2 or (select roll from public.enrollments where id=e1)<>2 then raise exception 'History not preserved';end if;
 insert into public.hifz_progress(enrollment_id,recorded_on) values(e1,'2026-01-01');
 select updated_at into ver from public.students where id=sid;
 begin perform public.save_madrasa_student(actor,sid,ver,payload,enroll||jsonb_build_object('roll',3),e1);raise exception 'Historical enrollment changed';exception when check_violation then null;end;
 if public.set_madrasa_student_photo(actor,sid,ver,'../unsafe.png') then raise exception 'Unsafe photo path accepted';end if;
 if not public.set_madrasa_student_photo(actor,sid,ver,sid::text||'/'||gen_random_uuid()||'.jpg') then raise exception 'Photo metadata update failed';end if;
 select updated_at into ver from public.students where id=sid;
 perform public.save_madrasa_student(actor,sid,ver,payload||'{"status":"left"}'::jsonb,null,null);
 if (select status from public.students where id=sid)<>'left' or (select count(*) from public.enrollments where student_id=sid)<>2 then raise exception 'Status update lost history';end if;
 if (select count(*) from public.audit_logs where target=sid::text)<5 then raise exception 'Student audit events missing';end if;
 raise notice 'Student transaction, duplicate roll, role, stale-write, history and photo metadata checks passed';
end $$;
rollback;
