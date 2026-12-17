-- Run on an isolated test database only.
begin;
do $$
declare a text;t text:=gen_random_uuid()::text; y uuid;c uuid;s uuid;v uuid;stamp timestamptz;st jsonb;code text;
begin
 if has_function_privilege('authenticated','public.save_student_admission(text,uuid,timestamptz,jsonb,jsonb,uuid)','EXECUTE')
 or has_function_privilege('anon','public.save_institution_settings(text,text,uuid)','EXECUTE')
 or has_table_privilege('authenticated','public.institution_settings','SELECT')
 or has_table_privilege('service_role','public.institution_settings','UPDATE') then raise exception 'Unsafe grants'; end if;
 select firebase_uid into a from public.users where status='active' and role in ('admin','super_admin') limit 1;
 if a is null then a:=gen_random_uuid()::text;insert into public.users(firebase_uid,email,role,status) values(a,a||'@example.invalid','admin','active');end if;
 insert into public.users(firebase_uid,email,role,status) values(t,t||'@example.invalid','teacher','active');
 begin perform public.save_institution_settings(t,null,null);raise exception 'Teacher access';exception when insufficient_privilege then null;end;
 select version into v from public.institution_settings;
 v:=public.save_institution_settings(a,'+8801700000000',v);
 assert (select head_mobile from public.institution_settings)='+8801700000000';
 begin perform public.save_institution_settings(a,null,null);raise exception 'Stale save';exception when serialization_failure then null;end;
 begin perform public.save_institution_settings(a,'bad',v);raise exception 'Invalid number';exception when check_violation then null;end;
 perform public.save_institution_settings(a,null,v);
 assert (select head_mobile from public.institution_settings) is null;
 insert into public.classes(code,name,sort_order) values(t,'Test class',(select max(sort_order)+1 from public.classes)) returning id into c;
 insert into public.academic_years(name,start_date,end_date) values(t,'2099-01-01','2099-12-31') returning id into y;
 st:='{"name":"Test","father":"Test","mother":"Test","guardian_phone":"+8801700000000","address":"Test","birth_date":"2018-01-01","admission_date":"2026-01-01","status":"active","blood_group":"AB-"}';
 s:=public.save_student_admission(a,null,null,st,jsonb_build_object('class_id',c,'academic_year_id',y,'roll',1),null);
 select updated_at,student_id into stamp,code from public.students where id=s;
 assert (select blood_group from public.students where id=s)='AB-';
 begin perform public.save_student_admission(t,s,stamp,st,null,null);raise exception 'Teacher edit';exception when insufficient_privilege then null;end;
 begin perform public.save_student_admission(a,s,stamp,st||'{"blood_group":"X"}',null,null);raise exception 'Invalid blood group';exception when check_violation then null;end;
 perform public.save_student_admission(a,s,stamp,st||'{"blood_group":"O+"}',null,null);
 assert (select blood_group from public.students where id=s)='O+';
 perform public.save_student_admission(a,s,(select updated_at from public.students where id=s),st-'blood_group',null,null);
 assert (select blood_group from public.students where id=s)='O+';
 perform public.save_student_admission(a,s,(select updated_at from public.students where id=s),st||'{"blood_group":null}',null,null);
 assert (select blood_group is null and student_id=code from public.students where id=s);
end $$;
rollback;
