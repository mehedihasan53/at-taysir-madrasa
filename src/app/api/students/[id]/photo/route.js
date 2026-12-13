import {sanitizePhoto} from '@/lib/photo-sanitize.mjs';
import {randomUUID} from 'node:crypto';
import {NextResponse} from 'next/server';
import {db,checked} from '@/lib/db';
import {studentActor,fail,dbFailure,validVersion} from '@/lib/student-api';
import {isUuid,imageType,photoPath} from '@/lib/student-policy.mjs';
export const runtime='nodejs';
const limit=2*1024*1024;
async function readImage(req){if(!req.body||Number(req.headers.get('content-length'))>limit)return null;const reader=req.body.getReader();let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();return null;}chunks.push(value);}return Buffer.concat(chunks);}finally{reader.releaseLock();}}
export async function GET(req,{params}){try{
 const {response}=await studentActor(req,false);if(response)return response;
 const {id}=await params;if(!isUuid(id))return fail('Not found',404);
 const row=checked(await db().from('students').select('photo').eq('id',id).maybeSingle());if(!photoPath(id,row?.photo))return fail('Not found',404);
 const {data,error}=await db().storage.from('student-photos').download(row.photo);if(error||!data||data.size>limit)return fail('Photo unavailable',404);
 const bytes=new Uint8Array(await data.arrayBuffer()),type=imageType(bytes);if(!type)return fail('Photo unavailable',404);
 return new Response(bytes,{headers:{'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}});
}catch{return fail('Photo unavailable',503)}}
export async function PUT(req,{params}){try{
 const {user,response}=await studentActor(req);if(response)return response;
 const {id}=await params,version=req.headers.get('x-student-version');if(!isUuid(id)||!validVersion(version))return fail('পেজ রিফ্রেশ করুন।',400);
 const row=checked(await db().from('students').select('id,updated_at').eq('id',id).maybeSingle());if(!row)return fail('শিক্ষার্থী পাওয়া যায়নি।',404);if(row.updated_at!==version)return fail('পেজ রিফ্রেশ করুন।',409);
 const bytes=await readImage(req);if(!bytes)return fail('ছবির সাইজ সর্বোচ্চ ২ MB।',400);const type=imageType(bytes);if(!type||req.headers.get('content-type')!==type)return fail('শুধু JPEG, PNG অথবা WebP ছবি গ্রহণযোগ্য।',400);
 let clean;try{clean=await sanitizePhoto(bytes,type)}catch{return fail('ছবিটি বৈধ নয় অথবা আকার বেশি।',400);}
 const path=`${id}/${randomUUID()}.webp`;const store=db().storage.from('student-photos');const upload=await store.upload(path,clean,{contentType:'image/webp',upsert:false,cacheControl:'0'});if(upload.error)return fail('ছবি আপলোড হয়নি।',503);
 const result=await db().rpc('set_madrasa_student_photo',{p_actor:user.firebase_uid,p_id:id,p_version:version,p_path:path});
 // A failed or ambiguous commit can leave a private orphan object. Never delete an object that may have been committed.
 if(result.error)return dbFailure(result.error);if(result.data!==true){await store.remove([path]);return fail('তথ্য পরিবর্তিত হয়েছে। আবার চেষ্টা করুন।',409);}
 return NextResponse.json({ok:true});
}catch{return fail('ছবি আপলোড হয়নি।',503)}}
