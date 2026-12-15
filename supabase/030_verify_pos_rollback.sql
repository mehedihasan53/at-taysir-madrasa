-- Run on a test project after 029. All synthetic records are rolled back.
begin;
do $$
declare token text:=gen_random_uuid()::text; a text; t text; c uuid; y uuid; s uuid; e uuid; f uuid; i uuid; first_charge uuid; second_charge uuid; p uuid; req uuid:=gen_random_uuid(); today date:=(now() at time zone 'Asia/Dhaka')::date; b jsonb; payload jsonb;
begin
 if has_function_privilege('anon','public.manage_madrasa_canteen(text,text,jsonb)','EXECUTE') or has_function_privilege('authenticated','public.manage_madrasa_canteen(text,text,jsonb)','EXECUTE') or has_table_privilege('service_role','public.canteen_charges','INSERT') or has_table_privilege('authenticated','public.canteen_student_totals','SELECT') then raise exception 'Unsafe privilege';end if;
 select firebase_uid into a from public.users where role in ('admin','super_admin') and status='active' limit 1;
 if a is null then a:='test-admin-'||token;insert into public.users(firebase_uid,email,role,status) values(a,a||'@example.invalid','admin','active');end if;
 t:='test-teacher-'||token;insert into public.users(firebase_uid,email,role,status) values(t,t||'@example.invalid','teacher','active');
 insert into public.classes(code,name,sort_order) values('test-'||token,'Synthetic canteen class',(select coalesce(max(sort_order),0)+1 from public.classes)) returning id into c;
 insert into public.academic_years(name,start_date,end_date) values('test-'||token,today,today+1) returning id into y;
 s:=public.save_madrasa_student(a,null,null,jsonb_build_object('name','Synthetic student','father','Test','mother','Test','guardian_phone','+8801712345678','address','Test','birth_date','2018-01-01','admission_date',today,'status','active'),jsonb_build_object('class_id',c,'academic_year_id',y,'roll',1),null);
 select id into e from public.enrollments where student_id=s and academic_year_id=y;
 select id into f from public.fee_types where code='canteen_arrears';

 if has_function_privilege('authenticated','public.canteen_pos(text,text,jsonb)','EXECUTE') or has_table_privilege('service_role','public.canteen_sales','UPDATE') then raise exception 'Unsafe POS';end if;
 b:=public.canteen_pos(a,'product','{"name":"Test","price":"10.25","category":"Test","active":true}');
 payload:=jsonb_build_object('request_id',req,'student_id',s,'enrollment_id',e,'lines',jsonb_build_array(jsonb_build_object('id',b->>'id','revision',1,'price','10.25','qty',2),jsonb_build_object('name','Test','price','2','qty',1)),'total','22.50','paid','10','method','cash');
 begin perform public.canteen_pos(t,'sale',payload);raise exception 'Teacher allowed';exception when insufficient_privilege then null;end;
 begin perform public.canteen_pos(a,'sale',payload||'{"method":"invalid"}');raise exception 'Bad payment';exception when check_violation then null;end;
 if exists(select 1 from public.canteen_charges where request_id=req) then raise exception 'Dangling charge';end if;
 begin perform public.canteen_pos(a,'sale',jsonb_set(payload,'{lines,0,price}','"9"')||'{"total":"20"}');raise exception 'Price forged';exception when check_violation then null;end;
 begin perform public.canteen_pos(a,'sale',payload||jsonb_build_object('student_id',gen_random_uuid()));raise exception 'Wrong student';exception when check_violation then null;end;
 perform public.canteen_pos(a,'sale',payload);
 perform public.canteen_pos(a,'sale',payload||jsonb_build_object('request_id',gen_random_uuid(),'paid','0'));
 perform public.canteen_pos(a,'sale',payload||jsonb_build_object('request_id',gen_random_uuid(),'paid','22.50','method','bkash'));
 perform public.canteen_pos(a,'product',b||'{"price":"15","active":false}');
 if not (public.canteen_pos(a,'sale',payload)?'duplicate') then raise exception 'Retry';end if;
 begin perform public.canteen_pos(a,'sale',payload||'{"paid":"0"}');raise exception 'Conflict';exception when unique_violation then null;end;
 if (select lines#>>'{0,price}' from public.canteen_sales where request_id=req)::numeric<>10.25 or not exists(select 1 from public.canteen_monthly_balances where student_id=s and billed=67.5 and paid=32.5 and balance=35) then raise exception 'Totals';end if;
 payload:=jsonb_build_object('student',s,'amount','12','balance','35','request',gen_random_uuid());
 perform public.collect_canteen(a,payload);
 if not(public.collect_canteen(a,payload)?'duplicate') then raise exception 'Collection retry';end if;
 perform public.collect_canteen(a,jsonb_build_object('student',s,'amount','23','balance','23','request',gen_random_uuid()));
 if not exists(select from public.canteen_student_totals where student_id=s and balance=0 and billed=67.5) then raise exception 'Collection failed';end if;
end $$;
rollback;
