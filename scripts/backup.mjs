// Requires PostgreSQL pg_dump and local PGHOST, PGPORT, PGUSER, PGDATABASE, PGPASSWORD.
// Do not put database passwords on the command line. This exports public and madrasa_private schemas, not Storage objects.
import {spawnSync} from 'node:child_process';
import {mkdirSync,existsSync,unlinkSync,chmodSync} from 'node:fs';
import path from 'node:path';
const required=['PGHOST','PGPORT','PGUSER','PGDATABASE','PGPASSWORD'];
if(required.some(k=>!process.env[k])){console.error('Set local PostgreSQL connection environment variables before backup.');process.exit(1);}
mkdirSync('backups',{recursive:true,mode:0o700});
const file=path.join('backups',`madrasa-${new Date().toISOString().replace(/[:.]/g,'-')}.dump`);
const r=spawnSync('pg_dump',['--format=custom','--schema=public','--schema=madrasa_private','--no-owner','--file',file],{env:{...process.env,PGSSLMODE:'require'},stdio:'ignore'});
if(r.status!==0){if(existsSync(file))unlinkSync(file);console.error('Backup failed. Check pg_dump installation, connection, and permissions.');process.exit(1);}
if(process.platform!=='win32')chmodSync(file,0o600);console.log('Local backup saved. Store it encrypted and test restoration in a separate database.');
