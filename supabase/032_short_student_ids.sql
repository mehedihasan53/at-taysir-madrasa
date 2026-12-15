begin;
set local lock_timeout='5s';
lock table public.students in share row exclusive mode;

-- Keep reservations even if a student is later removed. No FK cascade.
create schema if not exists madrasa_private;
create table if not exists madrasa_private.student_numbers(
 student_uuid uuid primary key, number bigint unique not null check(number>0),
 previous_code text
);
revoke all on madrasa_private.student_numbers from public,anon,authenticated,service_role;
alter table madrasa_private.student_numbers enable row level security;

-- Preserve any pre-existing canonical short codes.
insert into madrasa_private.student_numbers(student_uuid,number,previous_code)
select id,substring(student_id from 4)::bigint,student_id from public.students s
where student_id ~ '^ST-([0-9]{4}|[1-9][0-9]{4,})$' and student_id<>'ST-0000'
and not exists(select from madrasa_private.student_numbers where student_uuid=s.id);

insert into madrasa_private.student_numbers(student_uuid,number,previous_code)
select id,(select coalesce(max(number),0) from madrasa_private.student_numbers)
 + row_number() over(order by s.created_at,s.id),student_id
from public.students s where not exists(select from madrasa_private.student_numbers where student_uuid=s.id);

update public.students s set student_id='ST-'||lpad(n.number::text,greatest(4,length(n.number::text)),'0')
from madrasa_private.student_numbers n where n.student_uuid=s.id
and s.student_id is distinct from 'ST-'||lpad(n.number::text,greatest(4,length(n.number::text)),'0');

create or replace function madrasa_private.assign_student_number()
returns trigger language plpgsql security definer set search_path='' as $$
declare n bigint;
begin
 if tg_op='UPDATE' then
  if new.student_id is distinct from old.student_id or new.id is distinct from old.id then
   raise exception 'Student identifiers are immutable' using errcode='23514';
  end if;
  return new;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(534912,32);
 insert into madrasa_private.student_numbers(student_uuid,number)
 select new.id,coalesce(max(number),0)+1 from madrasa_private.student_numbers returning number into n;
 new.student_id:='ST-'||lpad(n::text,greatest(4,length(n::text)),'0');
 return new;
end $$;
revoke all on function madrasa_private.assign_student_number() from public,anon,authenticated,service_role;
create or replace trigger assign_madrasa_student_number before insert or update of student_id,id on public.students
for each row execute function madrasa_private.assign_student_number();
commit;
