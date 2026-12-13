-- V4.0.1: daily canteen charges roll into existing monthly fee invoices.
begin;
alter table public.payments add column if not exists invoice_amount_at_payment numeric(12,2) check(invoice_amount_at_payment>0);
create table if not exists public.canteen_charges (
 id uuid primary key default gen_random_uuid(), request_id uuid not null unique,
 invoice_id uuid not null references public.invoices(id), amount numeric(12,2) not null check(amount>0),
 note text check(length(note)<=200), purchased_on date not null,
 recorded_at timestamptz not null default now(), recorded_by text not null references public.users(firebase_uid),
 status text not null default 'posted' check(status in ('posted','void')),
 void_reason text, voided_at timestamptz, voided_by text references public.users(firebase_uid),
 check(status<>'void' or (length(trim(coalesce(void_reason,''))) between 3 and 300 and voided_at is not null and voided_by is not null))
);
create index if not exists canteen_charge_invoice_date on public.canteen_charges(invoice_id,purchased_on desc);
alter table public.canteen_charges enable row level security;
revoke all on public.canteen_charges from public,anon,authenticated,service_role;
grant select on public.canteen_charges to service_role;
-- Student-level identity survives promotion. Only a current active enrollment accepts new charges.
create or replace view public.canteen_student_directory with (security_invoker=true) as
 select s.id as student_id,s.student_id as student_code,s.name as student_name,s.status as student_status,
 e.id as enrollment_id,e.roll,e.class_id,e.class_name,e.year_name,e.can_charge
 from public.students s left join lateral (
 select en.id,en.roll,en.class_id,c.name as class_name,y.name as year_name,
 (s.status='active' and en.status='active' and c.status='active' and y.status='active' and (now() at time zone 'Asia/Dhaka')::date between y.start_date and y.end_date) as can_charge
 from public.enrollments en join public.classes c on c.id=en.class_id join public.academic_years y on y.id=en.academic_year_id
 where en.student_id=s.id order by (s.status='active' and en.status='active' and c.status='active' and y.status='active' and (now() at time zone 'Asia/Dhaka')::date between y.start_date and y.end_date) desc,y.start_date desc,en.id limit 1
 ) e on true;
create or replace view public.canteen_monthly_balances with (security_invoker=true) as
 select e.student_id, v.billing_period as month,v.student_name,v.student_code,
 sum(v.amount)::numeric as billed,sum(v.paid)::numeric as paid,sum(v.balance)::numeric as balance
 from public.finance_invoice_balances v join public.enrollments e on e.id=v.enrollment_id
 where v.fee_code='canteen_arrears' and v.status='open' group by e.student_id,v.billing_period,v.student_name,v.student_code;
create or replace view public.canteen_student_totals with (security_invoker=true) as
 select student_id,sum(billed) as billed,sum(paid) as paid,sum(balance) as balance from public.canteen_monthly_balances group by student_id;
create or replace view public.canteen_student_invoices with (security_invoker=true) as
 select v.*,e.student_id from public.finance_invoice_balances v join public.enrollments e on e.id=v.enrollment_id where v.fee_code='canteen_arrears';
revoke all on public.canteen_student_invoices from public,anon,authenticated,service_role;
grant select on public.canteen_student_invoices to service_role;
create or replace view public.canteen_charge_history with (security_invoker=true) as
 select c.*,e.student_id,v.billing_period,v.class_name,v.roll from public.canteen_charges c join public.finance_invoice_balances v on v.id=c.invoice_id join public.enrollments e on e.id=v.enrollment_id;
revoke all on public.canteen_student_directory,public.canteen_monthly_balances,public.canteen_student_totals,public.canteen_charge_history from public,anon,authenticated,service_role;
grant select on public.canteen_student_directory,public.canteen_monthly_balances,public.canteen_student_totals,public.canteen_charge_history to service_role;
create or replace function public.manage_madrasa_canteen(p_actor text,p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare eid uuid; sid uuid; req uuid; rid uuid; fid uuid; amt numeric; paid numeric; new_total numeric; note_text text; reason text; day_bd date; period text; inv public.invoices%rowtype; charge public.canteen_charges%rowtype;
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_action='charge' then
  eid:=(p_data->>'enrollment_id')::uuid; req:=(p_data->>'request_id')::uuid; amt:=public.madrasa_finance_amount(p_data->>'amount'); note_text:=nullif(trim(p_data->>'note'),'');
  if eid is null or req is null or length(note_text)>200 then raise exception 'Invalid charge' using errcode='23514'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('canteen:'||req::text,0));
  select * into charge from public.canteen_charges where request_id=req;
  if found then
   if charge.amount<>amt or charge.note is distinct from note_text or charge.recorded_by<>p_actor or not exists(select 1 from public.invoices where id=charge.invoice_id and enrollment_id=eid) then raise exception 'Request conflict' using errcode='23505';end if;
   return jsonb_build_object('id',charge.id,'invoice_id',charge.invoice_id,'duplicate',true);
  end if;
  day_bd:=(now() at time zone 'Asia/Dhaka')::date; period:=to_char(day_bd,'YYYY-MM');
  select e.student_id into sid from public.enrollments e join public.students s on s.id=e.student_id join public.classes c on c.id=e.class_id join public.academic_years y on y.id=e.academic_year_id where e.id=eid and e.status='active' and s.status='active' and c.status='active' and y.status='active' and day_bd between y.start_date and y.end_date for update of e,s for share of c,y;
  if not found then raise exception 'No active current enrollment' using errcode='23514'; end if;
  select id into fid from public.fee_types where code='canteen_arrears' and status='active' for share;
  if not found then raise exception 'Canteen fee unavailable' using errcode='23514';end if;
  select * into inv from public.invoices where enrollment_id=eid and fee_type_id=fid and billing_period=period and status='open' for update;
  if found then update public.invoices set amount=amount+amt where id=inv.id returning * into inv;
  else insert into public.invoices(enrollment_id,fee_type_id,billing_period,amount) values(eid,fid,period,amt) returning * into inv;end if;
  insert into public.canteen_charges(request_id,invoice_id,amount,note,purchased_on,recorded_by) values(req,inv.id,amt,note_text,day_bd,p_actor) returning id into rid;
 elsif p_action='void_charge' then
  rid:=(p_data->>'id')::uuid;reason:=trim(p_data->>'reason');
  if reason is null or length(reason) not between 3 and 300 then raise exception 'Reason required' using errcode='23514';end if;
  select * into charge from public.canteen_charges where id=rid;
  if not found then raise exception 'Charge missing' using errcode='23514';end if;
  select * into inv from public.invoices where id=charge.invoice_id for update;
  select * into charge from public.canteen_charges where id=rid for update;
  if charge.status<>'posted' or inv.status<>'open' then raise exception 'Charge already void' using errcode='23514';end if;
  select coalesce(sum(amount),0) into paid from public.payments where invoice_id=inv.id and status='posted';new_total:=inv.amount-charge.amount;
  if new_total<paid then raise exception 'Correct payments first' using errcode='23514';end if;
  if new_total=0 then update public.invoices set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=inv.id;
  else update public.invoices set amount=new_total where id=inv.id;end if;
  update public.canteen_charges set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=rid;
 else raise exception 'Invalid action' using errcode='23514';end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'canteen.'||p_action,rid::text);
 return jsonb_build_object('id',rid,'invoice_id',inv.id);
end $$;
revoke all on function public.manage_madrasa_canteen(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.manage_madrasa_canteen(text,text,jsonb) to service_role;
create or replace function public.manage_madrasa_finance(p_actor text,p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare eid uuid; iid uuid; rid uuid; req uuid; fid uuid; yr uuid; cid uuid; amt numeric; paid numeric; remain numeric; period text; reason text; method text; ref text; due date; inv public.invoices%rowtype; pay public.payments%rowtype; cash public.cash_entries%rowtype; n int:=0; skipped int:=0; existing public.invoices%rowtype; kind text; category text; description text;
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_action in ('rate','invoice') and exists(select 1 from public.fee_types where id=(p_data->>'fee_type_id')::uuid and code='canteen_arrears') then raise exception 'Use canteen ledger' using errcode='23514'; end if;
 if p_action='rate' then
  yr:=(p_data->>'year_id')::uuid; cid:=(p_data->>'class_id')::uuid; fid:=(p_data->>'fee_type_id')::uuid; amt:=public.madrasa_finance_amount(p_data->>'amount');
  perform 1 from public.academic_years where id=yr and status='active' for share; if not found then raise exception 'Invalid year' using errcode='23514'; end if;
  perform 1 from public.classes where id=cid and status='active' for share; if not found then raise exception 'Invalid class' using errcode='23514'; end if;
  perform 1 from public.fee_types where id=fid and status='active' for share; if not found then raise exception 'Invalid fee type' using errcode='23514'; end if;
  insert into public.fee_rates(academic_year_id,class_id,fee_type_id,amount) values(yr,cid,fid,amt) on conflict(academic_year_id,class_id,fee_type_id) do update set amount=excluded.amount,updated_at=now() returning id into rid;
 elsif p_action='invoice' then
  yr:=(p_data->>'year_id')::uuid; cid:=(p_data->>'class_id')::uuid; fid:=(p_data->>'fee_type_id')::uuid; amt:=public.madrasa_finance_amount(p_data->>'amount'); period:=trim(p_data->>'period'); due:=nullif(p_data->>'due_date','')::date;
  perform 1 from public.academic_years where id=yr and status='active' for share; if not found then raise exception 'Invalid year' using errcode='23514'; end if;
  perform 1 from public.classes where id=cid and status='active' for share; if not found then raise exception 'Invalid class' using errcode='23514'; end if;
  if not exists(select 1 from public.fee_types where id=fid and status='active') or period is null or length(period) not between 1 and 60 or jsonb_typeof(p_data->'enrollment_ids') is distinct from 'array' or jsonb_array_length(p_data->'enrollment_ids') not between 1 and 200 then raise exception 'Invalid invoice batch' using errcode='23514'; end if;
  if exists(select 1 from public.fee_types where id=fid and code in ('monthly','canteen_arrears')) and period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'Use YYYY-MM' using errcode='23514'; end if;
  if exists(select 1 from public.fee_types where id=fid and code='admission') and period<>'admission' then raise exception 'Invalid admission period' using errcode='23514'; end if;
  for eid in select distinct value::uuid from jsonb_array_elements_text(p_data->'enrollment_ids') order by 1 loop
   perform 1 from public.enrollments e join public.students s on s.id=e.student_id where e.id=eid and e.academic_year_id=yr and e.class_id=cid and e.status='active' and s.status='active' for update of e,s;
   if not found then raise exception 'Invalid enrollment' using errcode='23514'; end if;
   select * into existing from public.invoices where enrollment_id=eid and fee_type_id=fid and billing_period=period and status='open' for update;
   if found then
    if existing.status<>'open' or existing.amount<>amt or existing.due_date is distinct from due then raise exception 'Invoice conflict' using errcode='23505'; end if;
    skipped:=skipped+1;
   else
    insert into public.invoices(enrollment_id,fee_type_id,billing_period,amount,due_date) values(eid,fid,period,amt,due) returning id into rid;
    insert into public.audit_logs(actor_uid,action,target) values(p_actor,'finance.invoice',rid::text); n:=n+1;
   end if;
  end loop;
  return jsonb_build_object('created',n,'skipped',skipped);
 elsif p_action in ('payment','cash') then
  req:=(p_data->>'request_id')::uuid; if req is null then raise exception 'Missing request' using errcode='23514'; end if;
  amt:=public.madrasa_finance_amount(p_data->>'amount'); method:=p_data->>'method'; ref:=nullif(trim(p_data->>'reference'),'');
  if method is null or method not in ('cash','bank','bkash','nagad','other') or length(ref)>120 then raise exception 'Invalid method' using errcode='23514'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(req::text,0));
  if p_action='payment' then
   iid:=(p_data->>'invoice_id')::uuid;
   select * into pay from public.payments where request_id=req;
   if found then
    if pay.invoice_id is distinct from iid or pay.amount<>amt or pay.method<>method or pay.reference is distinct from ref or pay.received_by<>p_actor then raise exception 'Request conflict' using errcode='23505'; end if;
    return jsonb_build_object('id',pay.id,'receipt_number',pay.receipt_number,'duplicate',true);
   end if;
   select * into inv from public.invoices where id=iid for update;
   if not found or inv.status<>'open' then raise exception 'Invoice unavailable' using errcode='23514'; end if;
   select coalesce(sum(amount),0) into paid from public.payments where invoice_id=iid and status='posted'; remain:=inv.amount-paid-amt;
   if remain<0 then raise exception 'Overpayment' using errcode='23514'; end if;
   rid:=gen_random_uuid();
   insert into public.payments(id,invoice_id,receipt_number,amount,received_by,request_id,method,reference,balance_after,invoice_amount_at_payment) values(rid,iid,'AT-'||upper(replace(rid::text,'-','')),amt,p_actor,req,method,ref,remain,inv.amount);
  else
   kind:=p_data->>'kind'; category:=trim(p_data->>'category'); description:=trim(p_data->>'description');
   if kind is null or kind not in ('income','expense') or category is null or length(category) not between 1 and 100 or description is null or length(description) not between 1 and 300 then raise exception 'Invalid cash entry' using errcode='23514'; end if;
   select * into cash from public.cash_entries where request_id=req;
   if found then
    if cash.kind<>kind or cash.category<>category or cash.description<>description or cash.amount<>amt or cash.method<>method or cash.recorded_by<>p_actor then raise exception 'Request conflict' using errcode='23505'; end if;
    return jsonb_build_object('id',cash.id,'duplicate',true);
   end if;
   insert into public.cash_entries(request_id,kind,category,description,amount,method,recorded_by) values(req,kind,category,description,amt,method,p_actor) returning id into rid;
  end if;
 elsif p_action in ('void_payment','void_invoice','void_cash') then
  rid:=(p_data->>'id')::uuid; reason:=trim(p_data->>'reason'); if reason is null or length(reason) not between 3 and 300 then raise exception 'Reason required' using errcode='23514'; end if;
  if p_action='void_payment' then
   select invoice_id into iid from public.payments where id=rid;
   perform 1 from public.invoices where id=iid for update;
   update public.payments set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=rid and status='posted';
  elsif p_action='void_invoice' then
   perform 1 from public.invoices where id=rid for update;
   if exists(select 1 from public.canteen_charges where invoice_id=rid) then raise exception 'Void individual canteen entries instead' using errcode='23514'; end if;
   if exists(select 1 from public.payments where invoice_id=rid and status='posted') then raise exception 'Void posted payments first' using errcode='23514'; end if;
   update public.invoices set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=rid and status='open';
  else update public.cash_entries set status='void',void_reason=reason,voided_at=now(),voided_by=p_actor where id=rid and status='posted'; end if;
  if not found then raise exception 'Already void or missing' using errcode='23514'; end if;
 else raise exception 'Invalid action' using errcode='23514'; end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'finance.'||p_action,rid::text);
 return jsonb_build_object('id',rid);
end $$;
revoke all on function public.manage_madrasa_finance(text,text,jsonb),public.madrasa_finance_amount(text) from public,anon,authenticated,service_role;
grant execute on function public.manage_madrasa_finance(text,text,jsonb) to service_role;

commit;
