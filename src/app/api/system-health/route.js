import {NextResponse} from 'next/server';
import {sessionUser,sameOrigin} from '@/lib/access';import {rateAllowed} from '@/lib/security';
import {adminAuth} from '@/lib/firebase-admin';import {db} from '@/lib/db';
export const runtime='nodejs';export const maxDuration=30;
const reply=(body,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req){try{
 if(!sameOrigin(req))return reply({error:'Forbidden'},403);
 const user=await sessionUser(req.cookies.get('madrasa_session')?.value);if(user?.role!=='super_admin')return reply({error:'Forbidden'},403);
 if(!await rateAllowed('system-health',user.firebase_uid,5,60))return reply({error:'Too many requests'},429);
 const [firebase,sql]=await Promise.allSettled([adminAuth().listUsers(1),db().rpc('madrasa_release_health')]);
 const d=sql.status==='fulfilled'&&!sql.value.error?sql.value.data:null;
 return reply({checkedAt:new Date().toISOString(),firebase:firebase.status==='fulfilled',database:!!d?.database,schema:d?.schema_version==='6.2'&&d.result_corrections===true,privacy:!!(d?.private_sessions&&d?.private_students&&d?.private_photos&&d?.private_tables&&d?.private_views&&d?.private_rpcs&&d?.ledger_protected),classes:d?.class_count===7});
 }catch{return reply({error:'Health check unavailable'},503)}}
