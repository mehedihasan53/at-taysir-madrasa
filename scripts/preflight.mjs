// Run locally: node --env-file=.env.local scripts/preflight.mjs
// No values are printed or transmitted. This is configuration validation, not a live connection test.
import {createPrivateKey} from 'node:crypto';
import {managedSupabaseOrigin} from './release-safety.mjs';
const e=process.env,errors=[];
for(const k of ['NEXT_PUBLIC_FIREBASE_API_KEY','NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN','NEXT_PUBLIC_FIREBASE_PROJECT_ID','NEXT_PUBLIC_FIREBASE_APP_ID','FIREBASE_PROJECT_ID','FIREBASE_CLIENT_EMAIL','FIREBASE_PRIVATE_KEY','NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SECRET_KEY','SUPER_ADMIN_EMAIL','APP_ORIGIN'])if(!e[k]?.trim())errors.push(`${k}: missing`);
if(e.FIREBASE_PROJECT_ID&&e.NEXT_PUBLIC_FIREBASE_PROJECT_ID&&e.FIREBASE_PROJECT_ID!==e.NEXT_PUBLIC_FIREBASE_PROJECT_ID)errors.push('Firebase client and server projects differ');
if(e.FIREBASE_CLIENT_EMAIL&&!e.FIREBASE_CLIENT_EMAIL.endsWith('.iam.gserviceaccount.com'))errors.push('FIREBASE_CLIENT_EMAIL: invalid service account format');
if(e.FIREBASE_PRIVATE_KEY)try{createPrivateKey(e.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n'));}catch{errors.push('FIREBASE_PRIVATE_KEY: invalid private key format');}
if(e.NEXT_PUBLIC_SUPABASE_URL&&!managedSupabaseOrigin(e.NEXT_PUBLIC_SUPABASE_URL))errors.push('NEXT_PUBLIC_SUPABASE_URL: use your managed Supabase project origin');
if(e.SUPABASE_SECRET_KEY&&!/^sb_secret_[A-Za-z0-9_-]+$/.test(e.SUPABASE_SECRET_KEY))errors.push('SUPABASE_SECRET_KEY: use a new Supabase secret key, not a publishable/anon key');
for(const key of ['NEXT_PUBLIC_SUPABASE_URL','APP_ORIGIN'])if(e[key])try{const u=new URL(e[key]);if(u.origin!==e[key]||u.username||u.password||!(u.protocol==='https:'||(key==='APP_ORIGIN'&&u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))))throw Error();}catch{errors.push(`${key}: use an exact origin (no trailing slash, path or query; HTTPS except local development)`);}
if(e.WHATSAPP_ENABLED==='true')for(const k of ['WHATSAPP_ACCESS_TOKEN','WHATSAPP_PHONE_NUMBER_ID','WHATSAPP_GRAPH_VERSION','WHATSAPP_NOTICE_TEMPLATE','WHATSAPP_FEE_TEMPLATE','WHATSAPP_APP_SECRET','WHATSAPP_WEBHOOK_VERIFY_TOKEN'])if(!e[k]?.trim())errors.push(`${k}: missing while WhatsApp enabled`);
for(const k of Object.keys(e))if(k.startsWith('NEXT_PUBLIC_')&&/(PRIVATE|SECRET|TOKEN|PASSWORD|SERVICE_ROLE)/.test(k))errors.push(`${k}: a secret must never be a public variable`);
if(errors.length){console.error('Configuration not ready:\n'+errors.join('\n'));process.exitCode=1;}else console.log('Configuration format checks passed. Live credentials, database, and permissions still require testing.');
