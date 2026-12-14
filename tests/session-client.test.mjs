import test from 'node:test';
import assert from 'node:assert/strict';
import {createServerSession,readServerSession} from '../src/lib/session-client.mjs';

test('session status is requested without cache and reflects the server cookie',async t=>{
 let request;
 t.mock.method(globalThis,'fetch',async(...args)=>{
  request=args;
  return new Response(JSON.stringify({ok:true,authenticated:true}),{status:200});
 });

 assert.equal(await readServerSession(),true);
 assert.equal(request[0],'/api/session');
 assert.equal(request[1].cache,'no-store');
});

test('session status reports anonymous after the server rejects an expired cookie',async t=>{
 t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({ok:true,authenticated:false}),{status:200}));
 assert.equal(await readServerSession(),false);
});

test('session creation refreshes an updated Firebase claim before storing the cookie',async t=>{
 const requests=[],tokens=[];
 const user={getIdToken:async forceRefresh=>{
  assert.equal(forceRefresh,true);
  const token=`token-${tokens.length+1}`;
  tokens.push(token);
  return token;
 }};
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  requests.push({url,options,body:JSON.parse(options.body)});
  const result=requests.length===1?{refresh:true}:{ok:true};
  return new Response(JSON.stringify(result),{status:200});
 });

 await createServerSession(user,true);
 assert.equal(requests.length,2);
 assert.deepEqual(tokens,['token-1','token-2']);
 assert.deepEqual(requests.map(request=>request.body),[
  {token:'token-1',rememberMe:true},
  {token:'token-2',rememberMe:true},
 ]);
});

test('session creation rejects server authorization failures',async t=>{
 t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({error:'Denied'}),{status:403}));
 await assert.rejects(createServerSession({getIdToken:async()=> 'test-token'},false),{message:'denied'});
});
