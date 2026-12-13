-- Staging only. Run after 023. Read-only assertions in a rollback transaction.
begin;
do $$
declare sid uuid; begin
 select id into sid from public.grade_scales where name='At-Taysir Original GPA' and version=1;
 if sid is null or (select count(*) from public.grade_bands where scale_id=sid)<>7 then raise exception 'Original scale missing';end if;
 if exists(select 1 from (values ('A+',80,5),('A',70,4),('A-',60,3.5),('B',50,3),('C',40,2),('D',33,1),('F',0,0)) v(label,minimum,points) where not exists(select 1 from public.grade_bands b where b.scale_id=sid and b.label=v.label and b.min_percent=v.minimum and b.grade_point=v.points)) then raise exception 'Grade mismatch';end if;
 if (select count(*) from public.original_madrasa_subjects())<>46 then raise exception 'Subject mapping count mismatch';end if;
 if exists(select 1 from public.original_madrasa_subjects() m where not exists(select 1 from public.subjects s where s.code=m.subject_code and s.name=m.subject_name and s.status='active')) then raise exception 'Subject mismatch';end if;
 if has_function_privilege('anon','public.create_madrasa_original_exam(text,uuid,text)','EXECUTE') or has_function_privilege('authenticated','public.create_madrasa_original_exam(text,uuid,text)','EXECUTE') then raise exception 'Original exam API exposed';end if;
 raise notice 'Original result seed and privilege checks passed';
end $$;
rollback;
