import 'server-only';
import {adminAuth} from './firebase-admin';
import {findUser,db,checked} from './db';
import {sessionFingerprint,sessionIsOpen} from './session-policy.mjs';
import {isOwnerIdentity,isActiveIdentity,originAllowed,normalizeEmail} from './policy.mjs';
export const ownerEmail=()=>normalizeEmail(process.env.SUPER_ADMIN_EMAIL);
export const isOwner=d=>isOwnerIdentity(d,ownerEmail());
export const sameOrigin=req=>{const configured=process.env.APP_ORIGIN;if(process.env.NODE_ENV==='production'&&!configured)return false;return originAllowed(req.headers.get('origin'),req.url,configured);};
export async function activeUser(d){if(!d?.email_verified)return null;const u=await findUser(d.uid);return isActiveIdentity(d,u,ownerEmail())?u:null;}
export async function sessionUser(cookie){
 const hash=sessionFingerprint(cookie);if(!hash)return null;
 const auth=adminAuth();let identity;
 try{identity=await auth.verifySessionCookie(cookie,true)}catch(e){
  if(['auth/session-cookie-expired','auth/session-cookie-revoked','auth/invalid-session-cookie','auth/argument-error','auth/user-disabled','auth/user-not-found','auth/invalid-argument'].includes(e.code))return null;
  throw e;
 }
 const [user,session]=await Promise.all([activeUser(identity),db().from('auth_sessions').select('firebase_uid,expires_at,revoked_at').eq('session_hash',hash).maybeSingle().then(checked)]);
 return user&&sessionIsOpen(session,identity.uid)?user:null;
}
