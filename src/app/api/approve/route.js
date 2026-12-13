import {rateAllowed,readSmallJson} from '@/lib/security';
import {NextResponse} from 'next/server';
import {adminAuth} from '@/lib/firebase-admin';
import {db,checked,findUser} from '@/lib/db';
import {sessionUser,sameOrigin} from '@/lib/access';
const fail=(error,status)=>NextResponse.json({error},{status});
export async function POST(req){try{
 if(!sameOrigin(req))return fail('Forbidden',403);
 const owner=await sessionUser(req.cookies.get('madrasa_session')?.value);if(owner?.role!=='super_admin')return fail('Forbidden',403);
 if(!await rateAllowed('account-management',owner.firebase_uid,30))return fail('Too many requests',429);
 const body=await readSmallJson(req),uid=body?.uid;if(typeof uid!=='string'||!uid||uid.length>128)return fail('Invalid UID',400);
 const u=await findUser(uid);if(!u||u.status!=='pending'||!['admin','teacher'].includes(u.role))return fail('No pending request',404);
 const auth=adminAuth(),identity=await auth.getUser(uid);if(!identity.emailVerified||identity.disabled||identity.email?.toLowerCase()!==u.email)return fail('Email verification required',409);
 if(u.role==='admin'){
  const existing=checked(await db().from('users').select('firebase_uid').eq('role','admin').eq('status','active').limit(1));
  if(existing.length)return fail('Only one additional active Admin is allowed',409);
 }
 // Claim alone grants no app access: the active DB row must also match.
 await auth.setCustomUserClaims(uid,{...identity.customClaims,role:u.role});
 const result=await db().rpc('approve_madrasa_user',{p_actor:owner.firebase_uid,p_uid:uid,p_role:u.role});
 if(result.error?.code==='23505')return fail('Only one additional active Admin is allowed',409);
 if(result.error)throw Error('Approval transaction failed');
 if(result.data!==true)return fail('Account status changed',409);
 return NextResponse.json({ok:true});
 }catch{return fail('Approval unavailable',503)}}
