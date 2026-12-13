-- V4.0: Admin-only finance writes through transactional RPCs. Existing records retained.
begin;
alter table public.payments add column if not exists request_id uuid;
alter table public.payments add column if not exists method text not null default 'cash' check(method in ('cash','bank','bkash','nagad','other'));
alter table public.payments add column if not exists reference text check(length(reference)<=120);
alter table public.payments add column if not exists balance_after numeric(12,2) check(balance_after>=0);
alter table public.payments add column if not exists voided_at timestamptz;
alter table public.payments add column if not exists voided_by text references public.users(firebase_uid);
create unique index if not exists finance_payment_request on public.payments(request_id) where request_id is not null;
alter table public.invoices add column if not exists void_reason text;
alter table public.invoices add column if not exists voided_at timestamptz;
alter table public.invoices add column if not exists voided_by text references public.users(firebase_uid);
create table if not exists public.fee_rates (
 id uuid primary key default gen_random_uuid(), academic_year_id uuid not null references public.academic_years(id), class_id uuid not null references public.classes(id), fee_type_id uuid not null references public.fee_types(id), amount numeric(12,2) not null check(amount>0), updated_at timestamptz not null default now(), unique(academic_year_id,class_id,fee_type_id));
create table if not exists public.cash_entries (
 id uuid primary key default gen_random_uuid(), request_id uuid not null unique, kind text not null check(kind in ('income','expense')), category text not null check(length(trim(category)) between 1 and 100), description text not null check(length(trim(description)) between 1 and 300), amount numeric(12,2) not null check(amount>0), method text not null check(method in ('cash','bank','bkash','nagad','other')), recorded_by text not null references public.users(firebase_uid), recorded_at timestamptz not null default now(), status text not null default 'posted' check(status in ('posted','void')), void_reason text, voided_at timestamptz, voided_by text references public.users(firebase_uid), check(status<>'void' or length(trim(coalesce(void_reason,'')))>0));
-- Reissue a void invoice while retaining its history; only one open invoice per fee/period.
alter table public.invoices drop constraint if exists invoices_enrollment_id_fee_type_id_billing_period_key;
create unique index if not exists finance_one_open_invoice on public.invoices(enrollment_id,fee_type_id,billing_period) where status='open';
create index if not exists finance_invoices_enrollment on public.invoices(enrollment_id,status);
create index if not exists finance_payments_date on public.payments(paid_at,status);
create index if not exists finance_cash_date on public.cash_entries(recorded_at,status);
-- Restrict direct API writes even for service_role; RPC owner performs checked mutations.
do $$ declare t text; begin foreach t in array array['fee_types','fee_rates','invoices','payments','cash_entries'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated, service_role',t);
 execute format('grant select on public.%I to service_role',t);
 end loop; end $$;
create or replace view public.finance_invoice_balances with (security_invoker=true) as
 select i.id,i.enrollment_id,i.fee_type_id,i.billing_period,i.amount,i.due_date,i.status,i.created_at,i.void_reason,e.academic_year_id,e.class_id,e.roll,s.name as student_name,s.student_id as student_code,f.name as fee_name,f.code as fee_code,c.name as class_name,y.name as year_name,
 coalesce(p.paid,0)::numeric(12,2) as paid,
 (case when i.status='void' then 0 else i.amount-coalesce(p.paid,0) end)::numeric(12,2) as balance
 from public.invoices i join public.enrollments e on e.id=i.enrollment_id join public.students s on s.id=e.student_id join public.fee_types f on f.id=i.fee_type_id join public.classes c on c.id=e.class_id join public.academic_years y on y.id=e.academic_year_id
 left join lateral (select sum(amount) as paid from public.payments where invoice_id=i.id and status='posted') p on true;
revoke all on public.finance_invoice_balances from public,anon,authenticated,service_role;
grant select on public.finance_invoice_balances to service_role;
create or replace function public.madrasa_finance_amount(v text) returns numeric language plpgsql immutable set search_path='' as $$
begin if v is null or v !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$' or v::numeric<=0 then raise exception 'Invalid amount' using errcode='23514'; end if; return v::numeric; end $$;
create or replace function public.manage_madrasa_finance(p_actor text,p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare eid uuid; iid uuid; rid uuid; req uuid; fid uuid; yr uuid; cid uuid; amt numeric; paid numeric; remain numeric; period text; reason text; method text; ref text; due date; inv public.invoices%rowtype; pay public.payments%rowtype; cash public.cash_entries%rowtype; n int:=0; skipped int:=0; existing public.invoices%rowtype; kind text; category text; description text;
begin
 perform public.assert_madrasa_student_admin(p_actor);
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
   insert into public.payments(id,invoice_id,receipt_number,amount,received_by,request_id,method,reference,balance_after) values(rid,iid,'AT-'||upper(replace(rid::text,'-','')),amt,p_actor,req,method,ref,remain);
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
create or replace function public.madrasa_finance_summary(p_actor text,p_from date,p_to date) returns jsonb language plpgsql security invoker set search_path='' as $$
declare billed numeric; received numeric; outstanding numeric; income numeric; expense numeric; fees numeric; start_ts timestamptz; end_ts timestamptz;
begin perform public.assert_madrasa_student_admin(p_actor); if p_from is null or p_to is null or p_to<p_from or p_to-p_from>366 then raise exception 'Invalid dates' using errcode='23514'; end if;
 start_ts:=p_from::timestamp at time zone 'Asia/Dhaka'; end_ts:=(p_to+1)::timestamp at time zone 'Asia/Dhaka';
 select coalesce(sum(amount),0),coalesce(sum(paid),0),coalesce(sum(balance),0) into billed,received,outstanding from public.finance_invoice_balances where status='open';
 select coalesce(sum(amount),0) into fees from public.payments where status='posted' and paid_at>=start_ts and paid_at<end_ts;
 select coalesce(sum(amount) filter(where kind='income'),0),coalesce(sum(amount) filter(where kind='expense'),0) into income,expense from public.cash_entries where status='posted' and recorded_at>=start_ts and recorded_at<end_ts;
 return jsonb_build_object('billed',billed,'received',received,'outstanding',outstanding,'fees',fees,'income',income,'expense',expense,'net',fees+income-expense);
end $$;
revoke all on function public.madrasa_finance_summary(text,date,date) from public,anon,authenticated,service_role;
grant execute on function public.madrasa_finance_summary(text,date,date) to service_role;
commit;
