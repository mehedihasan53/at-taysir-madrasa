import 'server-only';
import {NextResponse} from 'next/server';
import {sessionUser,sameOrigin} from './access';
import {rateAllowed} from './security';
import {isAdminRole} from './student-policy.mjs';
export const fail=(error,status)=>NextResponse.json({error},{status});
export async function studentActor(req,write=true){
 if(write&&!sameOrigin(req))return {response:fail('অনুমোদিত নয়।',403)};
 const user=await sessionUser(req.cookies.get('madrasa_session')?.value);
 if(!isAdminRole(user?.role))return {response:fail('এই কাজের অনুমতি নেই।',403)};
 if(write&&!await rateAllowed('student-write',user.firebase_uid,40,60))return {response:fail('অনেকগুলো অনুরোধ করা হয়েছে। একটু পরে চেষ্টা করুন।',429)};
 return {user};
}
export function dbFailure(error){
 if(error?.code==='23505')return fail('এই শিক্ষাবর্ষে শিক্ষার্থীর ভর্তি, ক্লাসের রোল অথবা শিক্ষাবর্ষের নাম আগে থেকেই রয়েছে।',409);
 if(error?.code==='40001')return fail('তথ্য পরিবর্তিত হয়েছে। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।',409);
 if(['23514','23503','22P02','22007','22008'].includes(error?.code))return fail('তথ্যটি গ্রহণযোগ্য নয় অথবা এই ক্লাস/রোলের সঙ্গে পুরোনো রেকর্ড যুক্ত আছে।',409);
 if(error?.code==='42501')return fail('অনুমতি নেই।',403);
 return fail('ডাটাবেসে তথ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।',503);
}
export const validVersion=v=>typeof v==='string'&&v.length<=40&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v));
