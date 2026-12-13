import {NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {sessionUser,sameOrigin} from '@/lib/access';
import {rateAllowed,readSmallJson} from '@/lib/security';
import {fail} from '@/lib/student-api';
import {canTrackHifz,canManageHifz,validateHifz} from '@/lib/hifz-policy.mjs';
export const runtime='nodejs';
export async function POST(req){try{
 if(!sameOrigin(req))return fail('Unauthorized origin.',403);
 const u=await sessionUser(req.cookies.get('madrasa_session')?.value);
 if(!canTrackHifz(u?.role))return fail('Permission denied.',403);
 const input=validateHifz(await readSmallJson(req,12000));if(!input)return fail('Invalid Hifz data.',400);
 if(input.action!=='save'&&!canManageHifz(u.role))return fail('Permission denied.',403);
 if(!await rateAllowed('hifz-write',u.firebase_uid,90,60))return fail('Too many requests. Try again later.',429);
 const r=await db().rpc('manage_madrasa_hifz',{p_actor:u.firebase_uid,p_action:input.action,p_data:input.data});
 if(r.error){if(r.error.code==='42501')return fail('Permission denied.',403);if(['23505','23514','23503','40001','22P02','22007'].includes(r.error.code))return fail('Record changed or invalid. Reload and check the date and enrollment.',409);return fail('Operation not confirmed.',503);}
 return NextResponse.json({id:r.data});
 }catch{return fail('Operation not confirmed.',503);}}
