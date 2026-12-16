-- Disposable database only. Student numbers use a sequence.
begin;
do $$
declare y uuid; eid uuid; c uuid; sid uuid; en uuid; rev integer; batch jsonb;
 teacher text:='teacher-'||gen_random_uuid()::text;
begin
 insert into public.academic_years(name,start_date,end_date)
 values(teacher,'2188-01-01','2188-12-31') returning id into y;
 perform madrasa_private.ensure_year_exams(y);
 if (select count(*) from public.exams where academic_year_id=y and status='active')<>4
 or (select count(distinct (exam_id,class_id)) from public.exam_subjects where academic_year_id=y)<>28
 then raise exception 'Missing or duplicate default exams';end if;
 begin
  insert into public.exams(academic_year_id,name) values(y,'Annual Examination');
  raise exception 'Duplicate accepted';
 exception when unique_violation then null;end;
 select id,revision into strict eid,rev from public.exams where academic_year_id=y and default_term=1;
 select id into strict c from public.classes where code='1';
 insert into public.users(firebase_uid,email,role,status) values(teacher,teacher||'@example.invalid','teacher','active');
 insert into public.students(name,birth_date,father,mother,guardian_phone,address,admission_date)
 values('Synthetic','2181-01-01','Test','Test','+8801700000000','Test','2188-01-01') returning id into sid;
 insert into public.enrollments(student_id,class_id,academic_year_id,roll) values(sid,c,y,3) returning id into en;
 select jsonb_agg(jsonb_build_object('exam_subject_id',id,'enrollment_id',en,'score',77,'absent',false))
 into batch from public.exam_subjects where exam_id=eid and class_id=c;
 begin
  perform public.save_madrasa_marks(teacher,eid,c,rev,jsonb_build_array((batch->0)||'{"score":101}'::jsonb));
  raise exception 'Invalid marks accepted';
 exception when check_violation then null;end;
 if exists(select 1 from public.exam_roster where exam_id=eid) then raise exception 'Failed save locked roster';end if;
 perform public.save_madrasa_marks(teacher,eid,c,rev,batch);
 begin
  perform public.save_madrasa_marks(teacher,eid,c,rev,batch);
  raise exception 'Stale revision accepted';
 exception when serialization_failure then null;end;
 if (select count(*) from public.marks where enrollment_id=en)<>jsonb_array_length(batch)
 or (select count(*) from public.exam_roster where enrollment_id=en)<>1 then raise exception 'Roster or grade mismatch';end if;
end $$;
rollback;
