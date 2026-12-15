begin;
create table if not exists public.canteen_products(
 id uuid primary key default gen_random_uuid(), seed text unique,
 name text not null check(length(trim(name)) between 1 and 60),
 english text check(length(english)<=60), category text not null check(length(trim(category)) between 1 and 40),
 price numeric(12,2) check(price>0), active boolean not null default false,
 revision int not null default 1, check(not active or price is not null)
);
insert into public.canteen_products(seed,name,english,category)
select en,bn,en,cat from (values
 ('Chips','চিপস','Snacks'),('Biscuits','বিস্কুট','Snacks'),('Chocolate','চকলেট','Snacks'),
 ('Cake','কেক','Snacks'),('Bread','পাউরুটি','Snacks'),('Water','পানি','Drinks'),('Juice','জুস','Drinks'),
 ('Notebook','খাতা','Stationery'),('Pen','কলম','Stationery'),('Pencil','পেন্সিল','Stationery'),
 ('Eraser','রাবার','Stationery'),('Sharpener','শার্পনার','Stationery'),('Ruler','স্কেল','Stationery')
) v(en,bn,cat) on conflict(seed) do nothing;
create table if not exists public.canteen_sales(
 request_id uuid primary key, charge_id uuid unique not null references public.canteen_charges,
 payment_id uuid unique references public.payments, student_id uuid not null references public.students,
 actor text not null references public.users(firebase_uid), payload jsonb not null, lines jsonb not null
);
create index if not exists pos_student_sales on public.canteen_sales(student_id);
create index if not exists pos_current_enrollment on public.enrollments(student_id,status,academic_year_id);
create index if not exists pos_class_roll on public.enrollments(class_id,roll) where status='active';
alter table public.canteen_products enable row level security;
alter table public.canteen_sales enable row level security;
revoke all on public.canteen_products,public.canteen_sales from public,anon,authenticated,service_role;
grant select on public.canteen_products,public.canteen_sales to service_role;

create or replace function public.canteen_pos(p_actor text,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 product public.canteen_products%rowtype; sale public.canteen_sales%rowtype;
 req uuid; sid uuid; eid uuid; pid uuid; paid numeric; total numeric:=0;
 line jsonb; qty int; price_each numeric; title text; english_name text;
 items jsonb:='[]'; charge jsonb; receipt jsonb;
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_action='product' then
  price_each:=public.madrasa_finance_amount(p_data->>'price');
  if p_data->>'id' is null then
   insert into public.canteen_products(name,english,category,price,active)
   values(trim(p_data->>'name'),nullif(trim(p_data->>'english'),''),trim(p_data->>'category'),price_each,(p_data->>'active')::boolean)
   returning * into product;
  else
   update public.canteen_products set name=trim(p_data->>'name'),english=nullif(trim(p_data->>'english'),''),
    category=trim(p_data->>'category'),price=price_each,active=(p_data->>'active')::boolean,revision=revision+1
   where id=(p_data->>'id')::uuid and revision=(p_data->>'revision')::int returning * into product;
   if not found then raise exception 'Stale product' using errcode='23514';end if;
  end if;
  insert into public.audit_logs(actor_uid,action,target) values(p_actor,'canteen.product',product.id::text);
  return to_jsonb(product);
 end if;
 req:=(p_data->>'request_id')::uuid;sid:=(p_data->>'student_id')::uuid;eid:=(p_data->>'enrollment_id')::uuid;
 if p_action is distinct from 'sale' or req is null or coalesce(jsonb_array_length(p_data->'lines'),0) not between 1 and 40 then
  raise exception 'Invalid sale' using errcode='23514';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('canteen:'||req::text,0));
 select * into sale from public.canteen_sales where request_id=req;
 if found then
  if sale.actor<>p_actor or sale.payload<>p_data then raise exception 'Request conflict' using errcode='23505';end if;
  return jsonb_build_object('id',sale.charge_id,'duplicate',true);
 end if;
 perform 1 from public.enrollments where id=eid and student_id=sid for update;
 if not found then raise exception 'Wrong student' using errcode='23514';end if;
 for line in select value from jsonb_array_elements(p_data->'lines') loop
  qty:=(line->>'qty')::int;price_each:=public.madrasa_finance_amount(line->>'price');
  pid:=(line->>'id')::uuid; title:=trim(line->>'name');english_name:=null;
  if pid is not null then
   select * into product from public.canteen_products where id=pid and active for share;
   if not found or product.price is distinct from price_each or product.revision is distinct from (line->>'revision')::int then
    raise exception 'Refresh prices' using errcode='23514';end if;
   title:=product.name;english_name:=product.english;
  end if;
  if coalesce(qty,0) not between 1 and 999 or coalesce(length(title),0) not between 1 and 60 or price_each is null then
   raise exception 'Invalid item' using errcode='23514';end if;
  total:=total+price_each*qty;
  items:=items||jsonb_build_object('id',pid,'name',title,'english',english_name,'qty',qty,'price',price_each);
 end loop;
 paid:=case when p_data->>'paid'='0' then 0 else public.madrasa_finance_amount(p_data->>'paid') end;
 if paid is null or paid>total or total is distinct from public.madrasa_finance_amount(p_data->>'total') then
  raise exception 'Invalid amount' using errcode='23514';end if;
 charge:=public.manage_madrasa_canteen(p_actor,'charge',jsonb_build_object('enrollment_id',eid,'request_id',req,'amount',total,'note',left((items->0->>'name')||' ×'||(items->0->>'qty')||case when jsonb_array_length(items)>1 then ' +'||(jsonb_array_length(items)-1) else '' end,200)));
 if charge?'duplicate' then raise exception 'Charge conflict' using errcode='23505';end if;
 if paid>0 then
  receipt:=public.manage_madrasa_finance(p_actor,'payment',jsonb_build_object('invoice_id',charge->>'invoice_id','request_id',gen_random_uuid(),'amount',paid,'method',p_data->>'method','reference',p_data->>'reference'));
 end if;
 insert into public.canteen_sales values(req,(charge->>'id')::uuid,(receipt->>'id')::uuid,sid,p_actor,p_data,items);
 return charge;
end $$;
revoke all on function public.canteen_pos(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.canteen_pos(text,text,jsonb) to service_role;
commit;
