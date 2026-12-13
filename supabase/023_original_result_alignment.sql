-- V6.0 Original result rules: immutable source seed, opt-in new exams. No historical exam is modified.
begin;
insert into public.subjects(code,name) values
('orig_3bdfce0a268d154828af','বাংলা'),
('orig_5150e9982952734c0d3c','ইংরেজি'),
('orig_e3d36925feb092b8e18d','গণিত'),
('orig_6dfaf3f867efe2edd50f','সাধারণ জ্ঞান ও ত্বরিকায় তালিম'),
('orig_62df33ba9cade87ee720','কুরআন'),
('orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('orig_c88c70d41ce8fa1eed7f','সাধারণ জ্ঞান ও তরীকায়ে তালিম'),
('orig_ac4f3deaef72b0309d71','সমাজ বিজ্ঞান'),
('orig_5115e89df19ba81e602a','কুরআন ও সাধারণ জ্ঞান'),
('orig_66d48c6b0c3008eb1d75','ত্বরিকায় তালিম'),
('orig_2f112b7c2a2c16cd3cbd','সমাজ'),
('orig_36e0edacaaed624a52ef','ভূগোল ইতিহাস'),
('orig_5be5d1f145a9a4c51f46','তরিকায় তালিম ও হাদিস'),
('orig_aa0139385839061a69c1','আরবী'),
('orig_3d68d8c23aa466ae120c','কায়দা'),
('orig_4f71e8bf8c3ce9520f46','আরবী শিক্ষা ও আমপাড়া') on conflict(code) do nothing;
insert into public.grade_scales(name,version,status) values('At-Taysir Original GPA',1,'active') on conflict(name,version) do nothing;
insert into public.grade_bands(scale_id,label,min_percent,grade_point) select s.id,b.label,b.minimum,b.points from public.grade_scales s cross join (values ('A+',80,5),('A',70,4),('A-',60,3.5),('B',50,3),('C',40,2),('D',33,1),('F',0,0)) b(label,minimum,points) where s.name='At-Taysir Original GPA' and s.version=1 on conflict(scale_id,min_percent) do nothing;
create or replace function public.original_madrasa_subjects() returns table(class_code text,subject_code text,subject_name text) language sql immutable set search_path='' as $$ values
('1','orig_3bdfce0a268d154828af','বাংলা'),
('1','orig_5150e9982952734c0d3c','ইংরেজি'),
('1','orig_e3d36925feb092b8e18d','গণিত'),
('1','orig_6dfaf3f867efe2edd50f','সাধারণ জ্ঞান ও ত্বরিকায় তালিম'),
('1','orig_62df33ba9cade87ee720','কুরআন'),
('1','orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('2','orig_3bdfce0a268d154828af','বাংলা'),
('2','orig_5150e9982952734c0d3c','ইংরেজি'),
('2','orig_e3d36925feb092b8e18d','গণিত'),
('2','orig_c88c70d41ce8fa1eed7f','সাধারণ জ্ঞান ও তরীকায়ে তালিম'),
('2','orig_62df33ba9cade87ee720','কুরআন'),
('2','orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('3','orig_3bdfce0a268d154828af','বাংলা'),
('3','orig_5150e9982952734c0d3c','ইংরেজি'),
('3','orig_e3d36925feb092b8e18d','গণিত'),
('3','orig_ac4f3deaef72b0309d71','সমাজ বিজ্ঞান'),
('3','orig_5115e89df19ba81e602a','কুরআন ও সাধারণ জ্ঞান'),
('3','orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('3','orig_66d48c6b0c3008eb1d75','ত্বরিকায় তালিম'),
('4','orig_3bdfce0a268d154828af','বাংলা'),
('4','orig_5150e9982952734c0d3c','ইংরেজি'),
('4','orig_e3d36925feb092b8e18d','গণিত'),
('4','orig_2f112b7c2a2c16cd3cbd','সমাজ'),
('4','orig_36e0edacaaed624a52ef','ভূগোল ইতিহাস'),
('4','orig_62df33ba9cade87ee720','কুরআন'),
('4','orig_5be5d1f145a9a4c51f46','তরিকায় তালিম ও হাদিস'),
('5','orig_3bdfce0a268d154828af','বাংলা'),
('5','orig_5150e9982952734c0d3c','ইংরেজি'),
('5','orig_e3d36925feb092b8e18d','গণিত'),
('5','orig_36e0edacaaed624a52ef','ভূগোল ইতিহাস'),
('5','orig_62df33ba9cade87ee720','কুরআন'),
('5','orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('5','orig_66d48c6b0c3008eb1d75','ত্বরিকায় তালিম'),
('play','orig_3bdfce0a268d154828af','বাংলা'),
('play','orig_5150e9982952734c0d3c','ইংরেজি'),
('play','orig_e3d36925feb092b8e18d','গণিত'),
('play','orig_aa0139385839061a69c1','আরবী'),
('play','orig_3d68d8c23aa466ae120c','কায়দা'),
('play','orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('play','orig_66d48c6b0c3008eb1d75','ত্বরিকায় তালিম'),
('nursery','orig_3bdfce0a268d154828af','বাংলা'),
('nursery','orig_5150e9982952734c0d3c','ইংরেজি'),
('nursery','orig_e3d36925feb092b8e18d','গণিত'),
('nursery','orig_4f71e8bf8c3ce9520f46','আরবী শিক্ষা ও আমপাড়া'),
('nursery','orig_93f8c1a51f9fbad3aa51','হাদিস ও কালেমা'),
('nursery','orig_66d48c6b0c3008eb1d75','ত্বরিকায় তালিম')
$$;
revoke all on function public.original_madrasa_subjects() from public,anon,authenticated;
grant execute on function public.original_madrasa_subjects() to service_role;
create or replace function public.create_madrasa_original_exam(p_actor text,p_year uuid,p_name text) returns uuid language plpgsql security invoker set search_path='' as $$
declare eid uuid; sid uuid; begin
 perform public.assert_madrasa_student_admin(p_actor);
 if p_name is null or length(btrim(p_name)) not between 1 and 100 then raise exception 'Invalid exam name' using errcode='23514'; end if;
 perform 1 from public.academic_years where id=p_year and status='active' for share; if not found then raise exception 'Year not active' using errcode='23514'; end if;
 select id into sid from public.grade_scales where name='At-Taysir Original GPA' and version=1 and status='active';
 if sid is null or (select count(*) from public.grade_bands where scale_id=sid)<>7 or exists(select 1 from (values ('A+',80,5),('A',70,4),('A-',60,3.5),('B',50,3),('C',40,2),('D',33,1),('F',0,0)) v(label,minimum,points) where not exists(select 1 from public.grade_bands b where b.scale_id=sid and b.label=v.label and b.min_percent=v.minimum and b.grade_point=v.points)) then raise exception 'Original grade scale invalid' using errcode='23514'; end if;
 if exists(select 1 from public.original_madrasa_subjects() m where not exists(select 1 from public.subjects s where s.code=m.subject_code and s.name=m.subject_name and s.status='active')) then raise exception 'Original subjects invalid' using errcode='23514';end if;
 insert into public.exams(name,academic_year_id,grade_scale_id) values(btrim(p_name),p_year,sid) returning id into eid;
 insert into public.exam_subjects(exam_id,academic_year_id,class_id,subject_id,maximum_marks,pass_marks) select eid,p_year,c.id,s.id,100,33 from public.original_madrasa_subjects() m join public.classes c on c.code=m.class_code and c.status='active' join public.subjects s on s.code=m.subject_code where exists(select 1 from public.enrollments e join public.students st on st.id=e.student_id where e.class_id=c.id and e.academic_year_id=p_year and e.status='active' and st.status='active');
 if not found then raise exception 'No eligible original classes' using errcode='23514';end if;
 insert into public.audit_logs(actor_uid,action,target) values(p_actor,'result_original_exam',eid::text);return eid;
end $$;
revoke all on function public.create_madrasa_original_exam(text,uuid,text) from public,anon,authenticated;
grant execute on function public.create_madrasa_original_exam(text,uuid,text) to service_role;
-- Check exact source rules when original exams transition to active or published. Existing exams unchanged.
create or replace function public.check_madrasa_original_exam() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.status not in ('active','published') or new.status=old.status or not exists(select 1 from public.grade_scales where id=new.grade_scale_id and name='At-Taysir Original GPA' and version=1) then return new;end if;
 if (select count(*) from public.grade_bands where scale_id=new.grade_scale_id)<>7 or exists(select 1 from (values ('A+',80,5),('A',70,4),('A-',60,3.5),('B',50,3),('C',40,2),('D',33,1),('F',0,0)) v(label,minimum,points) where not exists(select 1 from public.grade_bands b where b.scale_id=new.grade_scale_id and b.label=v.label and b.min_percent=v.minimum and b.grade_point=v.points)) then raise exception 'Original grade scale invalid' using errcode='23514';end if;
 if exists(select 1 from public.exam_subjects es join public.classes c on c.id=es.class_id join public.subjects s on s.id=es.subject_id where es.exam_id=new.id and (es.maximum_marks<>100 or es.pass_marks<>33 or not exists(select 1 from public.original_madrasa_subjects() m where m.class_code=c.code and m.subject_code=s.code and m.subject_name=s.name))) or exists(select 1 from (select distinct class_id from public.exam_subjects where exam_id=new.id) x join public.classes c on c.id=x.class_id join public.original_madrasa_subjects() m on m.class_code=c.code where not exists(select 1 from public.exam_subjects es join public.subjects s on s.id=es.subject_id where es.exam_id=new.id and es.class_id=x.class_id and s.code=m.subject_code and s.name=m.subject_name)) then raise exception 'Original exam subjects invalid' using errcode='23514';end if;
 return new;
end $$;
revoke all on function public.check_madrasa_original_exam() from public,anon,authenticated;
grant execute on function public.check_madrasa_original_exam() to service_role;
drop trigger if exists madrasa_original_exam_rules on public.exams;
create trigger madrasa_original_exam_rules before update of status on public.exams for each row execute function public.check_madrasa_original_exam();
commit;
