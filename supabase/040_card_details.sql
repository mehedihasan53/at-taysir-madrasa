-- Additive. Existing admissions keep a null blood group.
begin;
set local lock_timeout='5s';
alter table public.students add column if not exists blood_group text
 check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-'));

create table if not exists public.institution_settings (
 singleton boolean primary key default true check(singleton),
 head_mobile text check (head_mobile ~ '^[+]8801[3-9][0-9]{8}$'),
 version uuid not null default gen_random_uuid(),
 updated_by text not null references public.users(firebase_uid),
 updated_at timestamptz not null default now()
);
alter table public.institution_settings enable row level security;
revoke all on public.institution_settings from public,anon,authenticated,service_role;
grant select on public.institution_settings to service_role;

-- Reuse all enrollment, ID allocation, version checks and auditing in the student RPC.
create or replace function public.save_student_admission(p_actor text,p_id uuid,p_version timestamptz,p_data jsonb,p_enrollment jsonb,p_enrollment_id uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare sid uuid;
begin
 sid:=public.save_madrasa_student(p_actor,p_id,p_version,p_data,p_enrollment,p_enrollment_id);
 if p_data ? 'blood_group' then
  update public.students set blood_group=p_data->>'blood_group' where id=sid
   and blood_group is distinct from (p_data->>'blood_group');
 end if;
 return sid;
end $$;

create or replace function public.save_institution_settings(p_actor text,p_mobile text,p_version uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare next_version uuid:=gen_random_uuid();
begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_version is null then
  insert into public.institution_settings(head_mobile,updated_by,version)
   values(p_mobile,p_actor,next_version) on conflict do nothing;
 else
  update public.institution_settings set head_mobile=p_mobile,updated_by=p_actor,updated_at=clock_timestamp(),version=next_version
   where singleton and version=p_version;
 end if;
 if not found then raise exception 'Settings changed' using errcode='40001'; end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'institution.contact','institution');
 return next_version;
end $$;
revoke all on function public.save_student_admission(text,uuid,timestamptz,jsonb,jsonb,uuid),public.save_institution_settings(text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.save_student_admission(text,uuid,timestamptz,jsonb,jsonb,uuid),public.save_institution_settings(text,text,uuid) to service_role;
notify pgrst,'reload schema';
commit;
