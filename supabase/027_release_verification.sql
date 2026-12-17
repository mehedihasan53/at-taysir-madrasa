-- V6.2: fail closed on missing application relations and exposed views/RPCs.
-- No student or financial records are modified.
begin;
create or replace function public.madrasa_release_health() returns jsonb language sql stable security invoker set search_path='' as $$
 with expected_tables(name) as (select unnest(array['institution_settings','mark_corrections','academic_years','audit_logs','auth_rate_limits','auth_sessions','canteen_products','canteen_sales','canteen_charges','cash_entries','classes','enrollments','exam_roster','exam_subjects','exams','fee_rates','fee_types','grade_bands','grade_scales','hifz_members','hifz_progress','hifz_revisions','invoices','marks','notices','payments','students','subjects','teachers','users','whatsapp_campaigns','whatsapp_consents','whatsapp_delivery_events','whatsapp_outbox']::text[])),
 expected_views(name) as (select unnest(array['canteen_charge_history','canteen_monthly_balances','canteen_student_directory','canteen_student_invoices','canteen_student_totals','finance_invoice_balances','hifz_directory','hifz_history']::text[])),
 expected_functions(name) as (select unnest(array['save_student_admission','save_institution_settings','correct_published_mark','approve_madrasa_user','assert_madrasa_student_admin','change_madrasa_account_status','check_madrasa_original_exam','close_madrasa_session','consume_madrasa_rate_limit','create_madrasa_original_exam','create_madrasa_year','log_madrasa_user_creation','madrasa_finance_amount','madrasa_cashbook','madrasa_finance_summary','madrasa_notice_write','madrasa_release_health','madrasa_whatsapp_admin','madrasa_whatsapp_claim','madrasa_whatsapp_consent','madrasa_whatsapp_delivery','madrasa_whatsapp_enqueue','madrasa_whatsapp_finish','collect_canteen','canteen_pos','manage_madrasa_canteen','manage_madrasa_finance','manage_madrasa_hifz','manage_madrasa_results','open_madrasa_session','original_madrasa_subjects','promote_madrasa_class','protect_exam_maximum','protect_madrasa_exam_roster','record_madrasa_denied','record_madrasa_login','save_madrasa_academic','save_madrasa_marks','save_madrasa_student','set_madrasa_student_photo','set_madrasa_teacher_photo','validate_madrasa_marks']::text[])),
 relations as (select c.oid,c.relname,c.relkind,c.relrowsecurity,c.reloptions from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='public'),
 routines as (select p.oid,p.proname from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public'),
 table_checks as (select not exists(select 1 from expected_tables e left join relations r on r.relname=e.name and r.relkind in ('r','p') where r.oid is null or not r.relrowsecurity or has_table_privilege('anon',r.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_table_privilege('authenticated',r.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) as ok),
 view_checks as (select not exists(select 1 from expected_views e left join relations r on r.relname=e.name and r.relkind='v' where r.oid is null or not coalesce('security_invoker=true'=any(r.reloptions),false) or has_table_privilege('anon',r.oid,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated',r.oid,'SELECT,INSERT,UPDATE,DELETE')) as ok),
 rpc_checks as (select not exists(select 1 from expected_functions e where not exists(select 1 from routines r where r.proname=e.name)) and not exists(select 1 from routines r join expected_functions e on e.name=r.proname where has_function_privilege('anon',r.oid,'EXECUTE') or has_function_privilege('authenticated',r.oid,'EXECUTE')) as ok)
 select jsonb_build_object('schema_version','6.2','database',true,
 'result_corrections',coalesce(
   has_function_privilege('service_role',to_regprocedure('public.correct_published_mark(text,uuid,uuid,integer,jsonb,text)'),'EXECUTE')
   and has_table_privilege('service_role',to_regclass('public.mark_corrections'),'SELECT')
   and has_table_privilege('service_role',to_regclass('public.mark_corrections'),'INSERT')
   and not has_table_privilege('service_role',to_regclass('public.mark_corrections'),'UPDATE,DELETE,TRUNCATE'),false),
 'private_sessions',not has_table_privilege('anon','public.auth_sessions','SELECT') and not has_table_privilege('authenticated','public.auth_sessions','SELECT'),
 'private_students',not has_table_privilege('anon','public.students','SELECT') and not has_table_privilege('authenticated','public.students','SELECT'),
 'private_photos',(select count(*)=2 from storage.buckets where id in ('student-photos','teacher-photos') and not public),
 'private_tables',(select ok from table_checks),'private_views',(select ok from view_checks),'private_rpcs',(select ok from rpc_checks),
 'ledger_protected',not has_table_privilege('service_role','public.payments','INSERT,UPDATE,DELETE,TRUNCATE') and not has_table_privilege('service_role','public.invoices','INSERT,UPDATE,DELETE,TRUNCATE') and not has_table_privilege('service_role','public.audit_logs','UPDATE,DELETE,TRUNCATE'),
 'class_count',(select count(*) from public.classes where code in ('play','nursery','1','2','3','4','5')));
$$;
revoke all on function public.madrasa_release_health() from public,anon,authenticated;
grant execute on function public.madrasa_release_health() to service_role;
commit;
