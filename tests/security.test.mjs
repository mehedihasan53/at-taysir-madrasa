import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validUid,validAccountAction,isActiveIdentity} from '../src/lib/policy.mjs';
for(const uid of [null,undefined,'','x'.repeat(129),'abc\n',12])test('reject invalid uid '+JSON.stringify(uid),()=>assert.equal(validUid(uid),false));
test('valid UID',()=>assert.equal(validUid('firebase-user-123'),true));
for(const action of ['approve','delete','activate','super_admin',undefined])test('reject unsupported account action '+action,()=>assert.equal(validAccountAction('target',action,'owner'),false));
test('owner cannot target self',()=>assert.equal(validAccountAction('owner','deactivate','owner'),false));
test('valid reject and deactivate',()=>{assert.equal(validAccountAction('target','reject','owner'),true);assert.equal(validAccountAction('target','deactivate','owner'),true)});
test('inactive teacher with stale Firebase claim blocked',()=>assert.equal(isActiveIdentity({uid:'t',email:'t@example.test',email_verified:true,role:'teacher'},{firebase_uid:'t',email:'t@example.test',role:'teacher',status:'inactive'},'owner@example.test'),false));
test('login and registration forms never submit credentials in a GET URL',()=>{
 const login=readFileSync(new URL('../src/app/login/page.jsx',import.meta.url),'utf8');
 const registration=readFileSync(new URL('../src/app/register/page.jsx',import.meta.url),'utf8');
 assert.match(login,/<form method="post"/);
 assert.match(registration,/<form method="post"/);
});
test('auth redesign preserves Firebase flows and registration role values',()=>{
 const login=readFileSync(new URL('../src/app/login/page.jsx',import.meta.url),'utf8');
 const registration=readFileSync(new URL('../src/app/register/page.jsx',import.meta.url),'utf8');
 assert.match(login,/signInWithEmailAndPassword/);
 assert.match(login,/signInWithPopup/);
 assert.match(login,/fetch\('\/api\/session'/);
 assert.match(login,/location\.assign\('\/dashboard'\)/);
 assert.match(registration,/createUserWithEmailAndPassword/);
 assert.match(registration,/fetch\('\/api\/register'/);
 assert.deepEqual([...registration.matchAll(/<option value="([^"]+)"/g)].map(([,value])=>value),['teacher','admin']);
 assert.match(registration,/minLength=\{8\}/);
});
