begin;
create or replace function public.collect_canteen(p_actor text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 sid uuid:=(p_data->>'student')::uuid;
 req uuid:=(p_data->>'request')::uuid;
 remaining numeric:=public.madrasa_finance_amount(p_data->>'amount');
 expected numeric:=public.madrasa_finance_amount(p_data->>'balance');
 ref text:='POS-'||req::text||'-'||remaining::text;
 previous public.payments%rowtype;
 row_due record; part numeric; first_payment boolean:=true;
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if sid is null or req is null or remaining>expected then raise exception 'Invalid collection' using errcode='23514';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(req::text,0));
 select * into previous from public.payments where request_id=req;
 if found then
  if previous.received_by<>p_actor or previous.reference is distinct from ref or not exists(select from public.canteen_student_invoices where id=previous.invoice_id and student_id=sid)
  then raise exception 'Request conflict' using errcode='23505';end if;
  return jsonb_build_object('duplicate',true);
 end if;
 perform 1 from public.students where id=sid for update;
 perform 1 from public.invoices i join public.canteen_student_invoices v on v.id=i.id where v.student_id=sid and i.status='open' order by i.id for update of i;
 if expected is distinct from (select balance from public.canteen_student_totals where student_id=sid) then raise exception 'Refresh balance' using errcode='23514';end if;
 for row_due in select id,balance from public.canteen_student_invoices where student_id=sid and status='open' and balance>0 order by billing_period,created_at,id loop
  part:=least(remaining,row_due.balance);
  perform public.manage_madrasa_finance(p_actor,'payment',jsonb_build_object('invoice_id',row_due.id,'request_id',case when first_payment then req else gen_random_uuid() end,'amount',part,'method','cash','reference',ref));
  remaining:=remaining-part;first_payment:=false;
  exit when remaining=0;
 end loop;
 if remaining<>0 then raise exception 'Allocation failed' using errcode='23514';end if;
 return jsonb_build_object('duplicate',false);
end $$;
revoke all on function public.collect_canteen(text,jsonb) from public,anon,authenticated;
grant execute on function public.collect_canteen(text,jsonb) to service_role;
commit;
