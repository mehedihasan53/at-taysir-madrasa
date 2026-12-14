import {rateAllowed,readSmallJson} from '@/lib/security';
import {NextResponse} from 'next/server';
import {adminAuth} from '@/lib/firebase-admin';
import {insertUser,findUser,db,checked} from '@/lib/db';
import {isOwner,activeUser,sameOrigin,sessionUser} from '@/lib/access';
import {sessionFingerprint} from '@/lib/session-policy.mjs';
import {recentLogin} from '@/lib/policy.mjs';
export const runtime='nodejs';
const fail=(error,status)=>NextResponse.json({error},{status});
const options={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/'};
export async function GET(req){
 try{
  const user=await sessionUser(req.cookies.get('madrasa_session')?.value);
  return NextResponse.json({ok:true,authenticated:Boolean(user)},{headers:{'Cache-Control':'private, no-store'}});
 }catch{return NextResponse.json({error:'Authentication service unavailable'},{status:503,headers:{'Cache-Control':'private, no-store'}});}
}
export async function POST(req){
 try{
  if(!sameOrigin(req))return fail('Forbidden',403);
  const body=await readSmallJson(req), token=body?.token, rememberMe=body?.rememberMe===true;
  if(typeof token!=='string'||!token||token.length>16384)return fail('Invalid token',400);
  if(body?.rememberMe!==undefined&&typeof body.rememberMe!=='boolean')return fail('Invalid session preference',400);
  const auth=adminAuth();let d;
  try{d=await auth.verifyIdToken(token,true)}catch(e){if(['auth/id-token-expired','auth/id-token-revoked','auth/argument-error','auth/invalid-id-token','auth/user-disabled','auth/user-not-found','auth/invalid-argument'].includes(e.code))return fail('Invalid credentials',401);throw e;}
  if(!await rateAllowed('session',d.uid))return fail('Too many requests',429);
  const denied=async(reason,message)=>{checked(await db().rpc('record_madrasa_denied',{p_uid:d.uid,p_reason:reason}));return fail(message,403);};
  if(!d.email_verified||!recentLogin(d))return await denied('unverified_or_stale','Verify email and sign in again');
  if(isOwner(d)){
   const u=await findUser(d.uid)||await insertUser({firebase_uid:d.uid,email:d.email.toLowerCase(),name:d.name||null,role:'super_admin',status:'active'});
   if(!u||u.role!=='super_admin'||u.status!=='active'||u.email!==d.email.toLowerCase())return await denied('owner_conflict','Owner account conflict');
   if(d.role!=='super_admin'){const identity=await auth.getUser(d.uid);await auth.setCustomUserClaims(d.uid,{...identity.customClaims,role:'super_admin'});return NextResponse.json({refresh:true});}
  }
  if(!await activeUser(d))return await denied('account_denied','Account pending or denied');
  const cookie=await auth.createSessionCookie(token,{expiresIn:28800000});
  if(checked(await db().rpc('open_madrasa_session',{p_uid:d.uid,p_hash:sessionFingerprint(cookie)}))!==true)return fail('Account unavailable',403);
  const res=NextResponse.json({ok:true});res.cookies.set('madrasa_session',cookie,{...options,...(rememberMe?{maxAge:28800}:{})});return res;
 }catch{return fail('Authentication service unavailable',503)}
}
export async function DELETE(req){try{if(!sameOrigin(req))return fail('Forbidden',403);const hash=sessionFingerprint(req.cookies.get('madrasa_session')?.value);if(hash)checked(await db().rpc('close_madrasa_session',{p_hash:hash}));const res=NextResponse.json({ok:true});res.cookies.set('madrasa_session','',{...options,maxAge:0});return res;}catch{return fail('Logout service unavailable',503);}}
