-- Disposable database only. Short student numbers are sequence-backed.
begin;
do $$
declare
 token text:=gen_random_uuid()::text;
 actor text:='admin-'||token;
 teacher text:='teacher-'||token;
 y uuid; c uuid; s uuid; e uuid; exam uuid; rev integer; cells jsonb;
begin
 select firebase_uid into actor from public.users where role='admin' and status='active';
 if actor is null then
  actor:='admin-'||token;
  insert into public.users(firebase_uid,email,role,status) values(actor,actor||'@example.invalid','admin','active');
 end if;
 insert into public.users(firebase_uid,email,role,status) values(teacher,teacher||'@example.invalid','teacher','active');
 insert into public.academic_years(name,start_date,end_date) values('test-'||token,'2199-01-01','2199-12-31') returning id into y;
 select id into strict c from public.classes where code='1';
 insert into public.students(name,birth_date,father,mother,guardian_phone,address,admission_date)
 values('Synthetic','2191-01-01','Test','Test','+8801700000000','Test','2199-01-01') returning id into s;
 insert into public.enrollments(student_id,class_id,academic_year_id,roll) values(s,c,y,1) returning id into e;
 exam:=public.create_madrasa_original_exam(actor,y,'Synthetic');
 perform public.manage_madrasa_results(actor,'activate',jsonb_build_object('exam_id',exam));
 select revision into rev from public.exams where id=exam;
 select jsonb_agg(jsonb_build_object('exam_subject_id',id,'enrollment_id',e,'score',80,'absent',false))
 into cells from public.exam_subjects where exam_id=exam;
 rev:=public.save_madrasa_marks(teacher,exam,c,rev,cells);
 perform public.manage_madrasa_results(actor,'publish',jsonb_build_object('exam_id',exam,'confirmed_rules',true));
 select revision into rev from public.exams where id=exam;
 begin
  perform public.save_madrasa_marks(teacher,exam,c,rev,cells);
  raise exception 'Published marks editable';
 exception when check_violation then null;end;
 begin
  perform public.correct_published_mark(teacher,exam,c,rev,cells->0,'Not authorized');
  raise exception 'Unexpected teacher access';
 exception when insufficient_privilege then null;end;
 perform public.correct_published_mark(actor,exam,c,rev,(cells->0)||'{"score":82}'::jsonb,'Test correction');
 begin
  perform public.correct_published_mark(actor,exam,c,rev,cells->0,'Stale revision');
  raise exception 'Unexpected stale edit';
 exception when serialization_failure then null;end;
 if not exists(select 1 from public.mark_corrections where exam_id=exam and actor_uid=actor and previous @> '{"score":80}' and replacement @> '{"score":82}')
 or not exists(select 1 from public.exams where id=exam and status='published' and revision=rev+1)
 or not exists(select 1 from public.marks where enrollment_id=e and score=82 and entered_by=actor)
 then raise exception 'Invalid correction history';end if;
end $$;
rollback;
