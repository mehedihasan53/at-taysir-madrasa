import {NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {studentActor,fail} from '@/lib/student-api';
import {readSmallJson} from '@/lib/security';
import {validateCanteen} from '@/lib/canteen-policy.mjs';
export const runtime='nodejs';
export async function POST(req){try{const {user,response}=await studentActor(req);if(response)return response;const input=validateCanteen(await readSmallJson(req,8000));if(!input)return fail('Invalid canteen data.',400);const r=await db().rpc('manage_madrasa_canteen',{p_actor:user.firebase_uid,p_action:input.action,p_data:input.data});if(r.error){if(r.error.code==='42501')return fail('Permission denied.',403);if(['23505','23514','23503','22003','22P02','40001'].includes(r.error.code))return fail('Invalid or conflicting entry.',409);return fail('Operation not confirmed.',503);}return NextResponse.json(r.data);}catch{return fail('Operation not confirmed.',503);}}
