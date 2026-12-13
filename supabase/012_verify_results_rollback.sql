-- Optional smoke test: run after 011. Synthetic data only; rollback always.
begin;
do $$
declare token text:=gen_random_uuid()::text; a text; t text; c uuid; y uuid; s uuid; e uuid; sub uuid; sc uuid; ex uuid; es uuid; v int; cells jsonb; st jsonb; begin
 if has_function_privilege('anon','public.save_madrasa_marks(text,uuid,uuid,integer,jsonb)','EXECUTE') or has_function_privilege('authenticated','public.manage_madrasa_results(text,text,jsonb)','EXECUTE') or has_table_privilege('anon','public.exam_roster','SELECT') then raise exception 'Browser privileges exposed';end if;
 select firebase_uid into a from public.users where role in ('admin','super_admin') and status='active' limit 1;
 if a is null then a:='test-admin-'||token;insert into public.users(firebase_uid,email,role,status) values(a,a||'@example.invalid','admin','active');end if;
 t:='test-teacher-'||token;insert into public.users(firebase_uid,email,role,status) values(t,t||'@example.invalid','teacher','active');
 insert into public.classes(code,name,sort_order) values('test-'||token,'Synthetic class',(select coalesce(max(sort_order),0)+1 from public.classes)) returning id into c;
 insert into public.academic_years(name,start_date,end_date) values('test-'||token,'2099-01-01','2099-12-31') returning id into y;
 st:='{"name":"Synthetic student","father":"Test","mother":"Test","guardian_phone":"+8801712345678","address":"Test","birth_date":"2018-01-01","admission_date":"2026-01-01","status":"active"}';
 s:=public.save_madrasa_student(a,null,null,st,jsonb_build_object('class_id',c,'academic_year_id',y,'roll',1),null);
 select id into e from public.enrollments where student_id=s and academic_year_id=y;
 begin perform public.manage_madrasa_results(t,'subject',jsonb_build_object('name','Unauthorized','code','bad-'||token));raise exception 'Teacher setup accepted';exception when insufficient_privilege then null;end;
 sub:=public.manage_madrasa_results(a,'subject',jsonb_build_object('name','Synthetic subject','code','test-'||token));
 sc:=public.manage_madrasa_results(a,'scale',jsonb_build_object('name','test-'||token,'version',1,'bands','[{"label":"P","min_percent":40},{"label":"F","min_percent":0}]'::jsonb));
 ex:=public.manage_madrasa_results(a,'exam',jsonb_build_object('name','Synthetic exam','year_id',y,'scale_id',sc));
 perform public.manage_madrasa_results(a,'exam_subject',jsonb_build_object('exam_id',ex,'class_id',c,'subject_id',sub,'maximum',100,'pass',40));
 select id into es from public.exam_subjects where exam_id=ex;
 perform public.manage_madrasa_results(a,'activate',jsonb_build_object('exam_id',ex));
 if not exists(select 1 from public.exam_roster where exam_id=ex and enrollment_id=e) then raise exception 'Roster missing';end if;
 begin perform public.manage_madrasa_results(a,'publish',jsonb_build_object('exam_id',ex,'confirmed_rules',true));raise exception 'Incomplete marks published';exception when check_violation then null;end;
 begin update public.enrollments set roll=2 where id=e;raise exception 'Roster roll changed';exception when check_violation then null;end;
 select revision into v from public.exams where id=ex;
 cells:=jsonb_build_array(jsonb_build_object('enrollment_id',e,'exam_subject_id',es,'score',101,'absent',false));
 begin perform public.save_madrasa_marks(t,ex,c,v,cells);raise exception 'Over-cap score accepted';exception when check_violation then null;end;
 cells:=jsonb_build_array(jsonb_build_object('enrollment_id',e,'exam_subject_id',es,'score',0,'absent',false));
 v:=public.save_madrasa_marks(t,ex,c,v,cells);
 begin perform public.save_madrasa_marks(t,ex,c,v-1,cells);raise exception 'Stale marks accepted';exception when serialization_failure then null;end;
 cells:=jsonb_build_array(jsonb_build_object('enrollment_id',e,'exam_subject_id',es,'score',null,'absent',true));
 v:=public.save_madrasa_marks(t,ex,c,v,cells);
 if not exists(select 1 from public.marks where enrollment_id=e and exam_subject_id=es and absent and score is null) then raise exception 'Absence not saved';end if;
 begin perform public.manage_madrasa_results(a,'publish',jsonb_build_object('exam_id',ex));raise exception 'Unconfirmed publish accepted';exception when check_violation then null;end;
 perform public.manage_madrasa_results(a,'publish',jsonb_build_object('exam_id',ex,'confirmed_rules',true));
 begin perform public.save_madrasa_marks(t,ex,c,v+1,cells);raise exception 'Published marks edited';exception when check_violation then null;end;
 raise notice 'Result rollback verification passed';
end $$;
rollback;
