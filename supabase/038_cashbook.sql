-- Additive extension of 015. No existing ledger entries are rewritten.
begin;
set local lock_timeout='5s';
create schema if not exists madrasa_private;
create table if not exists madrasa_private.salary_bills (
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null references public.teachers(id),
 period date not null check(extract(day from period)=1),
 amount numeric(12,2) not null check(amount>0),
 actor text not null references public.users(firebase_uid),
 created_at timestamptz not null default now(), unique(teacher_id,period)
);
-- The cash row remains the only source of paid amounts, dates and void status.
create table if not exists madrasa_private.cash_links (
 cash_id uuid primary key references public.cash_entries(id),
 salary_id uuid references madrasa_private.salary_bills(id),
 fund text check(length(trim(fund)) between 1 and 80),
 check(num_nonnulls(salary_id,fund)=1)
);
create index if not exists cash_salary_idx on madrasa_private.cash_links(salary_id);
alter table madrasa_private.salary_bills enable row level security;
alter table madrasa_private.cash_links enable row level security;
revoke all on madrasa_private.salary_bills,madrasa_private.cash_links from public,anon,authenticated,service_role;

create or replace function madrasa_private.cashbook_report(p_actor text,p_data jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
 start_day date; end_day date; lo timestamptz; hi timestamptz;
 opening numeric; summary jsonb; details jsonb; funds jsonb; salaries jsonb; staff jsonb;
begin
  start_day:=(p_data->>'from')::date; end_day:=(p_data->>'to')::date;
  summary:=public.madrasa_finance_summary(p_actor,start_day,end_day);
  lo:=start_day::timestamp at time zone 'Asia/Dhaka';
  hi:=(end_day+1)::timestamp at time zone 'Asia/Dhaka';
  select coalesce((select sum(amount) from public.payments where status='posted' and paid_at<lo),0)
   +coalesce((select sum(case kind when 'income' then amount else -amount end)
      from public.cash_entries where status='posted' and recorded_at<lo),0) into opening;
  select jsonb_agg(to_jsonb(g) order by kind,category) into details from (
   select 'fees' as kind,i.fee_name as category,sum(p.amount) as total from public.payments p
   join public.finance_invoice_balances i on i.id=p.invoice_id
   where p.status='posted' and p.paid_at>=lo and p.paid_at<hi group by i.fee_name
   union all
   select c.kind,c.category,sum(c.amount) from public.cash_entries c
   where c.status='posted' and c.recorded_at>=lo and c.recorded_at<hi group by c.kind,c.category
  ) g;
  select jsonb_agg(to_jsonb(f) order by fund) into funds from (
   select fund,coalesce(sum(delta) filter(where recorded_at<lo),0) as opening,
    coalesce(sum(delta) filter(where recorded_at>=lo and recorded_at<hi and delta>0),0) as income,
    coalesce(-sum(delta) filter(where recorded_at>=lo and recorded_at<hi and delta<0),0) as expense,
    coalesce(sum(delta) filter(where recorded_at<hi),0) as closing
   from (select l.fund,c.recorded_at,case c.kind when 'income' then c.amount else -c.amount end delta
   from madrasa_private.cash_links l join public.cash_entries c on c.id=l.cash_id
   where l.fund is not null and c.status='posted') movements group by fund
  ) f;
  select jsonb_agg(jsonb_build_object('id',id,'name',name,'designation',designation) order by name,id)
    into staff from public.teachers where status='active';
  select jsonb_agg(to_jsonb(s) order by period desc,name) into salaries from (
   select b.id,b.teacher_id,t.name,b.period,b.amount,b.amount-coalesce(sum(c.amount),0) as due,
    coalesce(jsonb_agg(jsonb_build_object('id',c.id,'amount',c.amount,'method',c.method,
      'date',to_char(c.recorded_at at time zone 'Asia/Dhaka','YYYY-MM-DD HH24:MI')) order by c.recorded_at,c.id)
      filter(where c.id is not null),'[]') as payments
   from madrasa_private.salary_bills b join public.teachers t on t.id=b.teacher_id
   left join madrasa_private.cash_links l on l.salary_id=b.id
   left join public.cash_entries c on c.id=l.cash_id and c.status='posted'
   group by b.id,t.name
  ) s;
  return summary||jsonb_build_object('opening',opening,'closing',opening+(summary->>'net')::numeric,
   'totalIncome',(summary->>'fees')::numeric+(summary->>'income')::numeric,
   'details',coalesce(details,'[]'),'funds',coalesce(funds,'[]'),'staff',coalesce(staff,'[]'),'salaries',coalesce(salaries,'[]'));
end $$;
revoke all on function madrasa_private.cashbook_report(text,jsonb) from public,anon,authenticated,service_role;

create or replace function public.madrasa_cashbook(p_actor text,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 start_day date;
 bill madrasa_private.salary_bills%rowtype; tid uuid; amount_due numeric; paid numeric;
 target uuid; prior uuid; label text; payload jsonb; response jsonb; req uuid;
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_action='report' then
  return madrasa_private.cashbook_report(p_actor,p_data);
 elsif p_action='salary' then
  tid:=(p_data->>'teacher')::uuid;
  start_day:=((p_data->>'month')||'-01')::date;
  amount_due:=public.madrasa_finance_amount(p_data->>'amount');
  if start_day is null or not exists(select 1 from public.teachers where id=tid and status='active')
   then raise exception 'Invalid salary' using errcode='23514'; end if;
  insert into madrasa_private.salary_bills(teacher_id,period,amount,actor) values(tid,start_day,amount_due,p_actor)
   on conflict(teacher_id,period) do nothing returning id into target;
  if target is null then
   select id into target from madrasa_private.salary_bills where teacher_id=tid and period=start_day and amount=amount_due;
   if target is null then raise exception 'Salary already set' using errcode='23505'; end if;
  else
   insert into public.audit_logs(actor_uid,action,target) values(p_actor,'finance.salary',target::text);
  end if;
  return jsonb_build_object('id',target);
 elsif p_action in ('salary_payment','fund') then
  req:=(p_data->>'request_id')::uuid;
  perform pg_advisory_xact_lock(hashtextextended(req::text,0));
  select id into prior from public.cash_entries where request_id=req;
  if p_action='salary_payment' then
   select * into bill from madrasa_private.salary_bills where id=(p_data->>'salary')::uuid for update;
   if not found then raise exception 'Unknown salary' using errcode='23514'; end if;
   select coalesce(sum(c.amount),0) into paid from madrasa_private.cash_links l join public.cash_entries c on c.id=l.cash_id
    where l.salary_id=bill.id and c.status='posted';
   if prior is null and (paid+public.madrasa_finance_amount(p_data->>'amount')>bill.amount
    or public.madrasa_finance_amount(p_data->>'expected_due')<>bill.amount-paid)
    then raise exception 'Overpayment' using errcode='23514'; end if;
   payload:=p_data||jsonb_build_object('kind','expense','category','Teacher salary','description',
    (select left(name,200) from public.teachers where id=bill.teacher_id)||' · '||to_char(bill.period,'YYYY-MM'));
  else
   label:=nullif(trim(p_data->>'fund'),'');
   if label is null or length(label)>80 then raise exception 'Invalid fund' using errcode='23514'; end if;
   payload:=p_data;
  end if;
  response:=public.manage_madrasa_finance(p_actor,'cash',payload);
  target:=(response->>'id')::uuid;
  if response->>'duplicate'='true' then
   if not exists(select 1 from madrasa_private.cash_links where cash_id=target and salary_id is not distinct from bill.id and fund is not distinct from label)
    then raise exception 'Conflicting request' using errcode='23505'; end if;
  else
   insert into madrasa_private.cash_links(cash_id,salary_id,fund) values(target,bill.id,label);
  end if;
  return response;
 end if;
 raise exception 'Unknown action' using errcode='23514';
end $$;
revoke all on function public.madrasa_cashbook(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.madrasa_cashbook(text,text,jsonb) to service_role;
commit;
