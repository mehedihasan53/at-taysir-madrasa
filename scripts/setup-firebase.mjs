// Run locally only: node scripts/setup-firebase.mjs /path/to/NEW-service-account.json
import fs from 'node:fs';
import path from 'node:path';
const input=process.argv[2];
if(!input){console.error('Usage: node scripts/setup-firebase.mjs <new-service-account.json>');process.exit(1);}
try{
 const json=JSON.parse(fs.readFileSync(input,'utf8'));
 const envFile=path.resolve('.env.local');
 let env=fs.readFileSync(fs.existsSync(envFile)?envFile:'.env.example','utf8');
 const project=env.match(/^FIREBASE_PROJECT_ID=(.*)$/m)?.[1]?.trim();
 if(json.type!=='service_account'||!project||json.project_id!==project||typeof json.client_email!=='string'||!json.client_email.endsWith('.iam.gserviceaccount.com')||typeof json.private_key!=='string'||!json.private_key.startsWith('-----BEGIN PRIVATE KEY-----'))throw Error('Invalid service account or wrong Firebase project');
 for(const [key,value] of Object.entries({FIREBASE_CLIENT_EMAIL:json.client_email,FIREBASE_PRIVATE_KEY:JSON.stringify(json.private_key)})){
  const line=`${key}=${value}`;
  env=new RegExp(`^${key}=.*$`,'m').test(env)?env.replace(new RegExp(`^${key}=.*$`,'m'),()=>line):env.trimEnd()+'\n'+line+'\n';
 }
 fs.writeFileSync(envFile,env,{mode:0o600});
 if(process.platform!=='win32')fs.chmodSync(envFile,0o600);
 console.log('Firebase credentials saved locally. Add your rotated SUPABASE_SECRET_KEY to .env.local separately.');
}catch{console.error('Setup failed: verify the JSON path, matching project, and local env file. No credential values were printed.');process.exitCode=1;}
