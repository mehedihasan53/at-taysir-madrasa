import {NextResponse} from 'next/server';
import {sessionUser,sameOrigin} from '@/lib/access';
import {adminAuth} from '@/lib/firebase-admin';
import {db,checked} from '@/lib/db';
import {rateAllowed,readSmallJson} from '@/lib/security';
import {validAccountAction} from '@/lib/policy.mjs';
const fail=(error,status)=>NextResponse.json({error},{status});
export const runtime='nodejs';
export async function POST(req){try{
 if(!sameOrigin(req))return fail('Forbidden',403);
 const owner=await sessionUser(req.cookies.get('madrasa_session')?.value);
 if(owner?.role!=='super_admin')return fail('Forbidden',403);
 if(!await rateAllowed('account-management',owner.firebase_uid,30))return fail('Too many requests',429);
 const body=await readSmallJson(req);
 if(!validAccountAction(body?.uid,body?.action,owner.firebase_uid))return fail('Invalid action',400);
 const ok=checked(await db().rpc('change_madrasa_account_status',{p_actor:owner.firebase_uid,p_uid:body.uid,p_action:body.action}));
 if(ok!==true)return fail('Account status changed or action not allowed',409);
 // Database status immediately blocks all app requests, even if Firebase revocation fails.
 let revocationPending=false;
 try{await adminAuth().revokeRefreshTokens(body.uid);}catch{revocationPending=true;}
 return NextResponse.json({ok:true,revocationPending});
 }catch{return fail('Account update unavailable',503);}}
