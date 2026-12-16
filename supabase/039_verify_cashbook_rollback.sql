-- Synthetic test only. Never run on production.
begin;
do $$
declare
 a text:=gen_random_uuid()::text; t text:=gen_random_uuid()::text; teacher uuid; bill uuid;
 day date:=(now() at time zone 'Asia/Dhaka')::date;
 dates jsonb:=jsonb_build_object('from',day,'to',day);
 before_report jsonb; after_report jsonb; payload jsonb; result jsonb;
begin
 if exists(select 1 from public.users where role='admin' and status='active') then
  select firebase_uid into a from public.users where role='admin' and status='active';
 else insert into public.users(firebase_uid,email,role,status) values(a,a||'@example.invalid','admin','active');end if;
 insert into public.users(firebase_uid,email,role,status) values(t,t||'@example.invalid','teacher','active');
 insert into public.teachers(name) values('Test staff') returning id into teacher;
 if has_function_privilege('anon','public.madrasa_cashbook(text,text,jsonb)','execute') or has_table_privilege('service_role','madrasa_private.salary_bills','insert') then raise exception 'Unsafe grant'; end if;
 begin perform public.madrasa_cashbook(t,'report',dates);raise exception 'Teacher access';exception when insufficient_privilege then null;end;
 before_report:=public.madrasa_cashbook(a,'report',dates);
 payload:=jsonb_build_object('teacher',teacher,'month','2026-01','amount','100.50');
 bill:=(public.madrasa_cashbook(a,'salary',payload)->>'id')::uuid;
 assert (public.madrasa_cashbook(a,'salary',payload)->>'id')::uuid=bill;
 payload:=jsonb_build_object('salary',bill,'expected_due','100.50','amount','60.25','method','cash','request_id',gen_random_uuid());
 result:=public.madrasa_cashbook(a,'salary_payment',payload);
 assert public.madrasa_cashbook(a,'salary_payment',payload)->>'duplicate'='true';
 begin perform public.madrasa_cashbook(a,'salary_payment',payload||jsonb_build_object('request_id',gen_random_uuid()));raise exception 'Overpayment';exception when check_violation then null;end;
 perform public.madrasa_cashbook(a,'salary_payment',payload||jsonb_build_object('request_id',gen_random_uuid(),'expected_due','40.25','amount','40.25'));
 payload:=jsonb_build_object('kind','income','category','Donation','description','Test','fund',a,'method','bank','request_id',gen_random_uuid(),'amount','110.75');
 perform public.madrasa_cashbook(a,'fund',payload);
 assert public.madrasa_cashbook(a,'fund',payload)->>'duplicate'='true';
 perform public.madrasa_cashbook(a,'fund',payload||jsonb_build_object('kind','expense','request_id',gen_random_uuid(),'category','Rent','amount','10'));
 after_report:=public.madrasa_cashbook(a,'report',dates);
 assert (after_report->>'closing')::numeric=(before_report->>'closing')::numeric+0.25;
 assert after_report->'funds' @> jsonb_build_array(jsonb_build_object('fund',a,'closing',100.75));
 assert after_report->'salaries' @> jsonb_build_array(jsonb_build_object('id',bill,'due',0));
 assert (public.madrasa_cashbook(a,'report',jsonb_build_object('from',day+1,'to',day+1))->>'opening')::numeric=(after_report->>'closing')::numeric;
 perform public.manage_madrasa_finance(a,'void_cash',jsonb_build_object('id',result->>'id','reason','QA void'));
 assert public.madrasa_cashbook(a,'report',dates)->'salaries' @> jsonb_build_array(jsonb_build_object('id',bill,'due',60.25));
end $$;
rollback;
