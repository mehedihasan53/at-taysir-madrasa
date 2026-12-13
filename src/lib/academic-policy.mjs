import {asciiDigits,isUuid,validDate,phone,validateYear,bangladeshToday} from './student-policy.mjs';
export const academicStatuses=['active','inactive'];
const clean=(x,n)=>typeof x==='string'&&x.trim().length<=n&&!/[\x00-\x1f\x7f]/.test(x)?x.trim():null;
const version=x=>typeof x==='string'&&x.length<=40&&/^\d{4}-\d{2}-\d{2}T/.test(x)&&Number.isFinite(Date.parse(x));
export function validateAcademic(kind,b,today=bangladeshToday()){
 if(!b||!academicStatuses.includes(b.status)|| (b.id!=null&&(!isUuid(b.id)||!version(b.version))))return null;
 if(!b.id&&b.status!=='active')return null;
 let data;
 if(kind==='teachers'){
  const name=clean(b.name,150),designation=clean(b.designation??'',100),qualification=clean(b.qualification??'',250),mobile=b.phone?phone(b.phone):null,joining_date=b.joining_date||null,uid=b.firebase_uid||null;
  if(!name||designation===null||qualification===null||(b.phone&&!mobile)||(joining_date&&(!validDate(joining_date)||joining_date>today))||(uid&&(typeof uid!=='string'||uid.length>128||/[\x00-\x1f\x7f]/.test(uid))))return null;
  data={name,designation,qualification,phone:mobile,joining_date,firebase_uid:uid};
 }else if(kind==='classes'){
  const name=clean(b.name,80),code=clean(b.code,24),raw=asciiDigits(b.sort_order??'');
  if(!name||!code||!/^[a-z0-9_-]+$/.test(code)||!/^\d{1,3}$/.test(raw))return null;
  data={name,code,sort_order:Number(raw)};
 }else if(kind==='years'){data=validateYear(b);if(!data)return null;}else return null;
 return {id:b.id||null,version:b.id?b.version:null,data:{...data,status:b.status}};
}
export function validatePromotion(b){
 if(!b||!['source_year','source_class','target_year','target_class'].every(k=>isUuid(b[k]))||b.source_year===b.target_year||b.source_class===b.target_class||!Array.isArray(b.rows)||b.rows.length<1||b.rows.length>200)return null;
 const ids=new Set(),rolls=new Set(),rows=[];
 for(const r of b.rows){const raw=asciiDigits(r?.roll??''),roll=Number(raw);if(!isUuid(r?.id)||!version(r?.version)||!/^\d{1,5}$/.test(raw)||roll<1||roll>99999||ids.has(r.id.toLowerCase())||rolls.has(roll))return null;ids.add(r.id.toLowerCase());rolls.add(roll);rows.push({id:r.id,version:r.version,roll});}
 return {source_year:b.source_year,source_class:b.source_class,target_year:b.target_year,target_class:b.target_class,rows};
}
export function nextClass(classes,source){const c=classes.find(x=>x.id===source);if(!c)return null;return [...classes].filter(x=>x.sort_order>c.sort_order).sort((a,b)=>a.sort_order-b.sort_order)[0]||null;}
