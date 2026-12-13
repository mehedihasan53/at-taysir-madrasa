-- Run on a test project after 017. All synthetic records are rolled back.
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
 payload:=jsonb_build_object('enrollment_id',e,'request_id',req,'amount','20.25','note','Biscuit');
 begin perform public.manage_madrasa_canteen(t,'charge',payload);raise exception 'Teacher can charge';exception when insufficient_privilege then null;end;
 b:=public.manage_madrasa_canteen(a,'charge',payload);first_charge:=(b->>'id')::uuid;i:=(b->>'invoice_id')::uuid;
 b:=public.manage_madrasa_canteen(a,'charge',payload);if (b->>'id')::uuid<>first_charge then raise exception 'Duplicate charge';end if;
 begin perform public.manage_madrasa_canteen(a,'charge',payload||jsonb_build_object('amount','21'));raise exception 'Changed retry';exception when unique_violation then null;end;
 b:=public.manage_madrasa_canteen(a,'charge',payload||jsonb_build_object('request_id',gen_random_uuid(),'amount','30.75'));second_charge:=(b->>'id')::uuid;
 if (b->>'invoice_id')::uuid<>i or not exists(select 1 from public.canteen_student_totals where student_id=s and billed=51 and balance=51) or (select count(*) from public.canteen_charges where invoice_id=i)<>2 then raise exception 'Monthly aggregation wrong';end if;
 begin perform public.manage_madrasa_finance(a,'invoice',jsonb_build_object('fee_type_id',f));raise exception 'Manual canteen bill allowed';exception when check_violation then null;end;
 begin perform public.manage_madrasa_finance(a,'void_invoice',jsonb_build_object('id',i,'reason','test reason'));raise exception 'Whole canteen invoice void allowed';exception when check_violation then null;end;
 b:=public.manage_madrasa_finance(a,'payment',jsonb_build_object('invoice_id',i,'amount','25','method','cash','request_id',gen_random_uuid()));p:=(b->>'id')::uuid;
 if not exists(select 1 from public.payments where id=p and balance_after=26 and invoice_amount_at_payment=51) then raise exception 'Receipt snapshot missing';end if;
 begin perform public.manage_madrasa_canteen(a,'void_charge',jsonb_build_object('id',second_charge,'reason','test reason'));raise exception 'Voiding below paid allowed';exception when check_violation then null;end;
 perform public.manage_madrasa_canteen(a,'void_charge',jsonb_build_object('id',first_charge,'reason','test correction'));
 if not exists(select 1 from public.canteen_student_totals where student_id=s and balance=5.75) then raise exception 'Void balance wrong';end if;
 perform public.manage_madrasa_finance(a,'void_payment',jsonb_build_object('id',p,'reason','test correction'));
 perform public.manage_madrasa_canteen(a,'void_charge',jsonb_build_object('id',second_charge,'reason','test correction'));
 if not exists(select 1 from public.invoices where id=i and status='void') or (select count(*) from public.canteen_charges where invoice_id=i and status='void')<>2 then raise exception 'History lost';end if;
 b:=public.manage_madrasa_canteen(a,'charge',payload||jsonb_build_object('request_id',gen_random_uuid()));if (b->>'invoice_id')::uuid=i then raise exception 'Voided invoice reused';end if;
 if not exists(select 1 from public.audit_logs where action='canteen.charge' and target=first_charge::text) then raise exception 'Audit missing';end if;
 raise notice 'Canteen rollback verification passed';
end $$;
rollback;
