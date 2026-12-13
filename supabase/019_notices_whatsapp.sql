-- V4.2: server-only notices, explicit phone-bound consent and durable WhatsApp outbox.
begin;
alter table public.notices add column if not exists updated_at timestamptz not null default now();
create index if not exists notices_public_idx on public.notices(published_at desc) where status='published';
create table if not exists public.whatsapp_consents (
 student_id uuid primary key references public.students(id), phone text not null check(phone ~ '^[1-9][0-9]{7,14}$'), granted boolean not null, updated_at timestamptz not null default now(), recorded_by text not null references public.users(firebase_uid));
create table if not exists public.whatsapp_campaigns (
 id uuid primary key, actor_uid text not null references public.users(firebase_uid), kind text not null check(kind in ('notice','fee')), label text not null, created_at timestamptz not null default now());
create table if not exists public.whatsapp_outbox (
 id uuid primary key default gen_random_uuid(), campaign_id uuid not null references public.whatsapp_campaigns(id), student_id uuid not null references public.students(id), phone text not null check(phone ~ '^[1-9][0-9]{7,14}$'), message text not null, parameters jsonb not null check(jsonb_typeof(parameters)='array'), state text not null default 'queued' check(state in ('queued','sending','accepted','delivered','read','failed','unknown','skipped')), provider_id text unique, error_code text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(campaign_id,student_id));
create table if not exists public.whatsapp_delivery_events (provider_id text primary key, state text not null check(state in ('delivered','read','failed')), updated_at timestamptz not null default now());
create index if not exists whatsapp_outbox_queue on public.whatsapp_outbox(campaign_id,state,created_at,id);
do $$ declare t text; begin foreach t in array array['whatsapp_consents','whatsapp_campaigns','whatsapp_outbox','whatsapp_delivery_events'] loop execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from public,anon,authenticated,service_role',t); execute format('grant select on public.%I to service_role',t); end loop; end $$;
create or replace function public.madrasa_whatsapp_admin(p_actor text) returns void language plpgsql security definer set search_path='' as $$ begin
 if not exists(select 1 from public.users where firebase_uid=p_actor and status='active' and role in ('super_admin','admin') for share) then raise exception 'Forbidden' using errcode='42501'; end if;
end $$;
create or replace function public.madrasa_notice_write(p_actor text,p_action text,p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare n public.notices%rowtype; rid uuid; begin
 perform public.madrasa_whatsapp_admin(p_actor);
 if p_action='create' then
  if length(trim(coalesce(p_data->>'title',''))) not between 1 and 150 or length(trim(coalesce(p_data->>'body',''))) not between 1 and 4000 then raise exception 'Invalid notice' using errcode='23514'; end if;
  insert into public.notices(title,body,title_en,body_en,created_by) values(p_data->>'title',p_data->>'body',nullif(p_data->>'title_en',''),nullif(p_data->>'body_en',''),p_actor) returning id into rid;
 else
  rid:=(p_data->>'id')::uuid; select * into n from public.notices where id=rid for update;
  if not found or n.updated_at is distinct from (p_data->>'version')::timestamptz then raise exception 'Stale notice' using errcode='40001'; end if;
  if p_action='edit' and n.status<>'archived' then
   if length(trim(coalesce(p_data->>'title',''))) not between 1 and 150 or length(trim(coalesce(p_data->>'body',''))) not between 1 and 4000 then raise exception 'Invalid notice' using errcode='23514'; end if;
   update public.notices set title=p_data->>'title',body=p_data->>'body',title_en=nullif(p_data->>'title_en',''),body_en=nullif(p_data->>'body_en',''),updated_at=clock_timestamp() where id=rid;
  elsif p_action='publish' and n.status='draft' then update public.notices set status='published',published_at=now(),updated_at=clock_timestamp() where id=rid;
  elsif p_action='archive' and n.status in ('draft','published') then update public.notices set status='archived',updated_at=clock_timestamp() where id=rid;
  else raise exception 'Invalid transition' using errcode='23514'; end if;
 end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'notice_'||p_action,rid::text); return rid;
end $$;
create or replace function public.madrasa_whatsapp_consent(p_actor text,p_student uuid,p_phone text,p_granted boolean) returns void language plpgsql security definer set search_path='' as $$ begin
 perform public.madrasa_whatsapp_admin(p_actor);
 if not exists(select 1 from public.students where id=p_student and whatsapp='+'||p_phone for share) then raise exception 'Phone changed or missing' using errcode='23514'; end if;
 insert into public.whatsapp_consents(student_id,phone,granted,recorded_by) values(p_student,p_phone,p_granted,p_actor) on conflict(student_id) do update set phone=excluded.phone,granted=excluded.granted,recorded_by=excluded.recorded_by,updated_at=clock_timestamp();
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,case when p_granted then 'whatsapp_consent_granted' else 'whatsapp_consent_revoked' end,p_student::text);
end $$;
create or replace function public.madrasa_whatsapp_enqueue(p_actor text,p_id uuid,p_kind text,p_label text,p_rows jsonb) returns uuid language plpgsql security definer set search_path='' as $$ declare r jsonb; begin
 perform public.madrasa_whatsapp_admin(p_actor);
 if exists(select 1 from public.whatsapp_campaigns where id=p_id and actor_uid=p_actor) then return p_id; end if;
 if p_kind not in ('notice','fee') or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 200 then raise exception 'Invalid campaign' using errcode='23514'; end if;
 insert into public.whatsapp_campaigns(id,actor_uid,kind,label) values(p_id,p_actor,p_kind,left(p_label,200));
 for r in select value from jsonb_array_elements(p_rows) loop
  if not exists(select 1 from public.students s join public.whatsapp_consents c on c.student_id=s.id where s.id=(r->>'student_id')::uuid and s.status='active' and s.whatsapp='+'||(r->>'phone') and c.phone=r->>'phone' and c.granted) then raise exception 'Consent changed' using errcode='40001'; end if;
  insert into public.whatsapp_outbox(campaign_id,student_id,phone,message,parameters) values(p_id,(r->>'student_id')::uuid,r->>'phone',r->>'message',r->'parameters');
 end loop;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'whatsapp_campaign_created',p_id::text); return p_id;
end $$;
create or replace function public.madrasa_whatsapp_claim(p_actor text,p_campaign uuid) returns jsonb language plpgsql security definer set search_path='' as $$ declare r public.whatsapp_outbox%rowtype; k text; begin
 perform public.madrasa_whatsapp_admin(p_actor);
 select kind into k from public.whatsapp_campaigns where id=p_campaign; if not found then return null; end if;
 -- A crashed worker is uncertain, never automatically re-send.
 update public.whatsapp_outbox set state='unknown',updated_at=clock_timestamp(),error_code='worker_interrupted' where campaign_id=p_campaign and state='sending' and updated_at<now()-interval '5 minutes';
 select * into r from public.whatsapp_outbox where campaign_id=p_campaign and state='queued' order by created_at,id limit 1 for update skip locked; if not found then return null; end if;
 if not exists(select 1 from public.students s join public.whatsapp_consents c on c.student_id=s.id where s.id=r.student_id and s.status='active' and s.whatsapp='+'||r.phone and c.phone=r.phone and c.granted) then
  update public.whatsapp_outbox set state='skipped',error_code='consent_or_phone_changed',updated_at=clock_timestamp() where id=r.id; return jsonb_build_object('skipped',true);
 end if;
 update public.whatsapp_outbox set state='sending',updated_at=clock_timestamp() where id=r.id;
 return jsonb_build_object('id',r.id,'phone',r.phone,'parameters',r.parameters,'kind',k);
end $$;
create or replace function public.madrasa_whatsapp_finish(p_actor text,p_id uuid,p_state text,p_provider text,p_error text) returns void language plpgsql security definer set search_path='' as $$ begin
 perform public.madrasa_whatsapp_admin(p_actor);
 if p_provider is not null then perform pg_advisory_xact_lock(hashtextextended(p_provider,0)); end if;
 if p_state not in ('accepted','failed','unknown') or (p_state='accepted' and coalesce(p_provider,'')='') then raise exception 'Invalid state' using errcode='23514'; end if;
 update public.whatsapp_outbox set state=p_state,provider_id=p_provider,error_code=left(p_error,100),updated_at=clock_timestamp() where id=p_id and state='sending';
 if p_state='accepted' then update public.whatsapp_outbox o set state=e.state,updated_at=clock_timestamp() from public.whatsapp_delivery_events e where o.id=p_id and o.provider_id=e.provider_id and o.state='accepted'; end if;
end $$;
create or replace function public.madrasa_whatsapp_delivery(p_provider text,p_state text) returns void language plpgsql security definer set search_path='' as $$ begin
 if p_state not in ('delivered','read','failed') then return; end if;
 if p_provider is null or length(p_provider)>512 then return; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_provider,0));
 insert into public.whatsapp_delivery_events as e(provider_id,state) values(p_provider,p_state) on conflict(provider_id) do update set state=case when e.state='read' or excluded.state='read' then 'read' when e.state='delivered' or excluded.state='delivered' then 'delivered' else 'failed' end,updated_at=clock_timestamp();
 update public.whatsapp_outbox o set state=e.state,updated_at=clock_timestamp() from public.whatsapp_delivery_events e where o.provider_id=p_provider and e.provider_id=p_provider and o.state in ('accepted','delivered','read','failed');
end $$;
revoke all on function public.madrasa_whatsapp_admin(text),public.madrasa_notice_write(text,text,jsonb),public.madrasa_whatsapp_consent(text,uuid,text,boolean),public.madrasa_whatsapp_enqueue(text,uuid,text,text,jsonb),public.madrasa_whatsapp_claim(text,uuid),public.madrasa_whatsapp_finish(text,uuid,text,text,text),public.madrasa_whatsapp_delivery(text,text) from public,anon,authenticated,service_role;
grant execute on function public.madrasa_notice_write(text,text,jsonb),public.madrasa_whatsapp_consent(text,uuid,text,boolean),public.madrasa_whatsapp_enqueue(text,uuid,text,text,jsonb),public.madrasa_whatsapp_claim(text,uuid),public.madrasa_whatsapp_finish(text,uuid,text,text,text),public.madrasa_whatsapp_delivery(text,text) to service_role;
commit;
