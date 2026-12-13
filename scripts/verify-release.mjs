// Local quality gates. No deployment, database writes or external WhatsApp sends.
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
const npm=process.platform==='win32'?'npm.cmd':'npm';
const tasks=[['Unit tests',['test']],['Configuration format',['run','preflight']],['Dependency audit',['run','audit:dependencies']],['Production build',['run','build']]];
let failed=0;
if(!existsSync('package-lock.json')){console.error('FAIL Dependency lockfile missing: run npm install, retain and review the lockfile.');failed++;}
for(const [label,args] of tasks){const result=spawnSync(npm,args,{stdio:'inherit',shell:process.platform==='win32',timeout:600000,env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'}});const ok=result.status===0;console.log(`${ok?'PASS':'FAIL'} ${label}`);if(!ok)failed++;}
if(failed){console.error('Release is NOT verified. Resolve the failed gates.');process.exitCode=1;}else console.log('Local gates passed. Staging database, authentication, browser, backup recovery and PDF checks are still mandatory before release.');
