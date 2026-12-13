import {rateAllowed,readSmallJson} from '@/lib/security';
import {NextResponse} from 'next/server';
import {adminAuth} from '@/lib/firebase-admin';
import {insertUser} from '@/lib/db';
import {ownerEmail,sameOrigin} from '@/lib/access';
import {validRegistration,normalizeEmail,recentLogin} from '@/lib/policy.mjs';
const fail=(error,status)=>NextResponse.json({error},{status});
export async function POST(req){try{
 if(!sameOrigin(req))return fail('Forbidden',403);
 const body=await readSmallJson(req);if(!body||!validRegistration(body))return fail('Invalid input',400);
 const {token,name,role}=body;let d;const auth=adminAuth();
 try{d=await auth.verifyIdToken(token,true)}catch(e){if(['auth/id-token-expired','auth/id-token-revoked','auth/argument-error','auth/invalid-id-token','auth/user-disabled','auth/user-not-found','auth/invalid-argument'].includes(e.code))return fail('Invalid token',401);throw e;}
 if(!await rateAllowed('register',d.uid,5))return fail('Too many requests',429);
 const email=normalizeEmail(d.email);if(!email||email===ownerEmail()||!recentLogin(d))return fail('Use a valid recent sign-in or owner Google login',403);
 const u=await insertUser({firebase_uid:d.uid,email,name:name.trim(),role,status:'pending'});
 if(!u||u.email!==email)return fail('Account conflict',409);
 return NextResponse.json({status:u.status,role:u.role});
 }catch{return fail('Registration unavailable',503)}}
