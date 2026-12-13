import 'server-only';
import {createHash} from 'node:crypto';
import {db,checked} from './db';
import {validUid} from './policy.mjs';
export async function rateAllowed(action,uid,limit=12,seconds=60){
 if(!validUid(uid))return false;
 const bucket=action+':'+createHash('sha256').update(uid).digest('hex');
 return checked(await db().rpc('consume_madrasa_rate_limit',{p_bucket:bucket,p_limit:limit,p_seconds:seconds}))===true;
}
// Reject oversized JSON before parsing where Content-Length is supplied; cap streamed bytes too.
export async function readSmallJson(req,max=20000){
 if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return null;
 if(Number(req.headers.get('content-length'))>max||!req.body)return null;
 const reader=req.body.getReader();let size=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();return null;}chunks.push(value);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return null;}finally{reader.releaseLock();}
}
