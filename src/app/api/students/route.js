import {NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {studentActor,fail,dbFailure} from '@/lib/student-api';
import {readSmallJson} from '@/lib/security';
import {validateStudent,validateEnrollment} from '@/lib/student-policy.mjs';
export const runtime='nodejs';
export async function POST(req){try{
 const {user,response}=await studentActor(req);if(response)return response;
 const b=await readSmallJson(req),data=validateStudent(b),enrollment=validateEnrollment(b?.enrollment);
 if(!data||data.status!=='active'||!enrollment)return fail('নাম, জন্ম/ভর্তির তারিখ, অভিভাবক, শিক্ষাবর্ষ, ক্লাস ও রোল সঠিকভাবে দিন।',400);
 const {data:id,error}=await db().rpc('save_student_admission',{p_actor:user.firebase_uid,p_id:null,p_version:null,p_data:data,p_enrollment:enrollment,p_enrollment_id:null});
 return error?dbFailure(error):NextResponse.json({id},{status:201});
}catch{return fail('শিক্ষার্থী ভর্তি করা যায়নি।',503)}}
