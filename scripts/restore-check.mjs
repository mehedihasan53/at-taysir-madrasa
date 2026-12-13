// Restore ONLY into a dedicated empty local test database, never production.
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {isDisposableDb} from './release-safety.mjs';
const e=process.env,file=process.argv[2];
if(!isDisposableDb(e,'restore')||!file||!existsSync(file)||!file.endsWith('.dump')){console.error('Refusing restore: supply a .dump and explicit local PGHOST, PGPORT, PGUSER, PGDATABASE=madrasa_restore_test.');process.exit(1)}
const env={...e,PGSSLMODE:'prefer'};
function run(cmd,args){const r=spawnSync(cmd,args,{env,encoding:'utf8',stdio:['ignore','pipe','pipe']});if(r.status!==0){console.error(cmd+' failed. Use an empty local Supabase-compatible staging database and check local permissions.');process.exit(1)}return r.stdout.trim()}
const count=run('psql',['-X','-At','-v','ON_ERROR_STOP=1','-c',"select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p','v','m');"]);
if(count!=='0'){console.error('Refusing restore: target public schema is not empty.');process.exit(1)}
run('pg_restore',['--exit-on-error','--single-transaction','--no-owner','--dbname',e.PGDATABASE,file]);
const verified=run('psql',['-X','-At','-v','ON_ERROR_STOP=1','-c',"select count(*) from information_schema.tables where table_schema='public' and table_name in ('students','users','enrollments','marks','invoices','payments','auth_sessions');"]);
if(verified!=='7'){console.error('Restore completed but required tables are missing.');process.exit(1)}const security=run('psql',['-X','-At','-v','ON_ERROR_STOP=1','-c',"select coalesce((h->>'private_tables')::boolean and (h->>'private_views')::boolean and (h->>'private_rpcs')::boolean and (h->>'ledger_protected')::boolean,false) from (select public.madrasa_release_health() h) s;"]);if(security!=='t'){console.error('Restore security checks failed. Do not expose restored data.');process.exit(1)}console.log('Local restore schema and privilege smoke check passed. Verify row counts, separate Storage backups, and application workflows before use.');
