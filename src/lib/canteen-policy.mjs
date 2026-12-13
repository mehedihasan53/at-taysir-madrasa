import {money} from './finance-policy.mjs';
import {asciiDigits,isUuid} from './student-policy.mjs';
const clean=(v,max,min=0)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(v)?v.trim():null;
export function validateCanteen(body){const d=body?.data;if(!d||typeof d!=='object')return null;const action=body.action;
 if(action==='charge'){const amount=money(d.amount),note=d.note==null?'':clean(d.note,200);if(!amount||note===null||!isUuid(d.enrollment_id)||!isUuid(d.request_id))return null;return {action,data:{amount,note,enrollment_id:d.enrollment_id,request_id:d.request_id}};}
 if(action==='void_charge'){const reason=clean(d.reason,300,3);return reason&&isUuid(d.id)?{action,data:{id:d.id,reason}}:null;}return null;}
export function monthValue(v,today){const m=asciiDigits(v).trim();return /^\d{4}-(0[1-9]|1[0-2])$/.test(m)&&m>='1900-01'&&m<=today.slice(0,7)?m:today.slice(0,7);}
export function rollValue(v){const s=asciiDigits(v).trim();return /^\d{1,5}$/.test(s)&&Number(s)>0?Number(s):null;}
export function canteenRequestKey(enrollment){return 'madrasa-canteen:charge:'+enrollment;}
