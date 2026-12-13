-- Run only on staging after migrations. Synthetic data, no external messages. All changes rolled back.
begin;
do $$ declare actor text:='verify-comm-admin-'||gen_random_uuid()::text; teacher text:='verify-comm-teacher-'||gen_random_uuid()::text; sid uuid; nid uuid; ver timestamptz; cid uuid:=gen_random_uuid(); claimed jsonb; rid uuid; provider text:='test-'||gen_random_uuid()::text; begin
 if exists(select 1 from public.users where role='admin' and status='active') then raise exception 'Use staging with no active ordinary Admin'; end if;
 insert into public.users(firebase_uid,email,role,status) values(actor,actor||'@example.invalid','admin','active'),(teacher,teacher||'@example.invalid','teacher','active');
 insert into public.students(student_id,name,birth_date,father,mother,guardian_phone,whatsapp,address,admission_date,status) values('TEST-'||gen_random_uuid()::text,'Synthetic','2015-01-01','Test','Test','+8801700000000','+8801700000000','Test','2025-01-01','active') returning id into sid;
 begin perform public.madrasa_notice_write(teacher,'create','{"title":"test","body":"body"}');raise exception 'Teacher unexpectedly allowed';exception when insufficient_privilege then null;end;
 nid:=public.madrasa_notice_write(actor,'create','{"title":"test","body":"body"}');select updated_at into ver from public.notices where id=nid;
 perform public.madrasa_notice_write(actor,'publish',jsonb_build_object('id',nid,'version',ver));
 if not exists(select 1 from public.notices where id=nid and status='published' and published_at is not null) then raise exception 'Publish failed'; end if;
 perform public.madrasa_whatsapp_consent(actor,sid,'8801700000000',true);
 perform public.madrasa_whatsapp_enqueue(actor,cid,'notice','Test',jsonb_build_array(jsonb_build_object('student_id',sid,'phone','8801700000000','message','test','parameters',jsonb_build_array('title','body'))));
 claimed:=public.madrasa_whatsapp_claim(actor,cid);rid:=(claimed->>'id')::uuid;
 if rid is null or public.madrasa_whatsapp_claim(actor,cid) is not null then raise exception 'Claim idempotence failed'; end if;
 perform public.madrasa_whatsapp_delivery(provider,'read');perform public.madrasa_whatsapp_finish(actor,rid,'accepted',provider,null);perform public.madrasa_whatsapp_delivery(provider,'delivered');
 if not exists(select 1 from public.whatsapp_outbox where id=rid and state='read') then raise exception 'Delivery ordering failed'; end if;
 cid:=gen_random_uuid();perform public.madrasa_whatsapp_enqueue(actor,cid,'notice','Test',jsonb_build_array(jsonb_build_object('student_id',sid,'phone','8801700000000','message','test','parameters',jsonb_build_array('title','body'))));perform public.madrasa_whatsapp_consent(actor,sid,'8801700000000',false);
 if (public.madrasa_whatsapp_claim(actor,cid)->>'skipped') is distinct from 'true' then raise exception 'Revoked consent was not skipped'; end if;
 raise notice 'Communication rollback assertions passed';
end $$;
rollback;
