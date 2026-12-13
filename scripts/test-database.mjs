// Only for a disposable, already migrated LOCAL Supabase-compatible DB. Never production.
import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {isDisposableDb,releaseHealthPassed} from './release-safety.mjs';
const e=process.env;
if(!isDisposableDb(e)||e.MADRASA_CONFIRM_DB_TEST!=='YES_DISPOSABLE'){console.error('Refusing database tests: set a dedicated local madrasa_test database and explicit confirmation in .env.test.local.');process.exit(1);}
const dir=fileURLToPath(new URL('../supabase/',import.meta.url));
const env={...e,PGSSLMODE:'prefer',PGCONNECT_TIMEOUT:'10',PGOPTIONS:'-c statement_timeout=60000 -c lock_timeout=10000'};
const base=['-X','-At','-v','ON_ERROR_STOP=1'];
function run(args){const r=spawnSync('psql',[...base,...args],{env,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:120000,maxBuffer:1024*1024});if(r.error||r.status!==0)throw new Error('psql unavailable or database assertion failed');return r.stdout.trim();}
const mutable=['users','students','teachers','academic_years','enrollments','audit_logs','exams','exam_subjects','marks','invoices','payments','notices','hifz_progress','auth_rate_limits','exam_roster','fee_rates','cash_entries','canteen_charges','whatsapp_consents','whatsapp_campaigns','whatsapp_outbox','whatsapp_delivery_events','hifz_members','hifz_revisions','auth_sessions'];
const emptySql='select '+mutable.map(t=>`(select count(*) from public.${t})`).join('+')+';';
try{
 if(run(['-c',emptySql])!=='0')throw Error('Database contains operational records; use a newly migrated, disposable test database.');
 const health=JSON.parse(run(['-c','select public.madrasa_release_health();']));if(!releaseHealthPassed(health))throw Error('Release health check failed. Apply migrations to staging first.');
 let passed=0;const files=readdirSync(dir).filter(n=>/^\d{3}_verify.*rollback\.sql$/.test(n)).sort();
 for(const file of files){try{run(['-f',dir+file]);if(run(['-c',emptySql])!=='0')throw Error('Synthetic data remained');console.log('PASS '+file);passed++;}catch{console.error('FAIL '+file+'; run this file in the isolated database to inspect the SQL error.');process.exit(1);}}
 console.log(`${passed}/${files.length} rollback scripts passed. No live production or external service requests made.`);
}catch(err){console.error(err.message);process.exitCode=1;}
