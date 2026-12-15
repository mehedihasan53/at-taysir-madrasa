// Read-only live checks. Requires rotated credentials in .env.local and 027 migration.
import {initializeApp,cert,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {createClient} from '@supabase/supabase-js';
import {releaseHealthPassed,managedSupabaseOrigin} from './release-safety.mjs';
const env=process.env;let failed=0;
async function check(label,fn){try{await fn();console.log('PASS '+label)}catch{failed++;console.error('FAIL '+label+' (check credentials, permissions, network or migration)')}}
const required=['FIREBASE_PROJECT_ID','FIREBASE_CLIENT_EMAIL','FIREBASE_PRIVATE_KEY','NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SECRET_KEY'];
if(required.some(k=>!env[k])){console.error('Missing required local credentials. No live requests made.');process.exit(1)}
if(env.FIREBASE_PROJECT_ID!==env.NEXT_PUBLIC_FIREBASE_PROJECT_ID||!env.SUPABASE_SECRET_KEY.startsWith('sb_secret_')||!managedSupabaseOrigin(env.NEXT_PUBLIC_SUPABASE_URL)){console.error('Unexpected project or credential format. No live requests made.');process.exit(1)}
let app;await check('Firebase Admin identity read',async()=>{app=initializeApp({credential:cert({projectId:env.FIREBASE_PROJECT_ID,clientEmail:env.FIREBASE_CLIENT_EMAIL,privateKey:env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n')})});await getAuth(app).listUsers(1)});
const db=createClient(env.NEXT_PUBLIC_SUPABASE_URL,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(15000)})}});
await check('Supabase schema and private storage',async()=>{const {data,error}=await db.rpc('madrasa_release_health');if(!error&&data?.result_corrections!==true)console.error('Missing correction support. Verify 033 followed by the current 027.');if(error||!releaseHealthPassed(data))throw Error()});
await check('Supabase finance schema read',async()=>{for(const table of ['invoices','payments','audit_logs','auth_sessions']){const r=await db.from(table).select('*',{head:true,count:'exact'}).limit(1);if(r.error)throw Error()}});
if(app)await deleteApp(app);process.exitCode=failed?1:0;
