export const studentStatuses=['active','passed','left'];
export const statusLabels={active:'সক্রিয়',passed:'পাস করেছে',left:'ছেড়ে গেছে'};
export const isAdminRole=role=>['super_admin','admin'].includes(role);
export const isUuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const asciiDigits=v=>String(v??'').replace(/[০-৯]/g,c=>String('০১২৩৪৫৬৭৮৯'.indexOf(c)));
export function validDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'1900-01-01'||v>'2200-12-31')return false;const d=new Date(v+'T00:00:00Z');return !isNaN(d)&&d.toISOString().slice(0,10)===v;}
export function bangladeshToday(now=new Date()){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)?v.trim():null;
export function phone(v){const s=asciiDigits(v).trim().replace(/[\s()-]/g,'');if(/^01[3-9]\d{8}$/.test(s))return '+88'+s;if(/^\+?[1-9]\d{7,14}$/.test(s))return s.startsWith('+')?s:'+'+s;return null;}
export function enrollmentChanged(enrollment,fields){
 return !enrollment||fields.class_id!==enrollment.class_id||asciiDigits(fields.roll).trim()!==String(enrollment.roll);
}
export function validateEnrollment(b){if(!b||!isUuid(b.class_id)||!isUuid(b.academic_year_id))return null;const raw=asciiDigits(b.roll).trim();const roll=Number(raw);if(!/^\d{1,5}$/.test(raw)||!Number.isInteger(roll)||roll<1||roll>99999)return null;return {class_id:b.class_id,academic_year_id:b.academic_year_id,roll};}
export const bloodGroups=['A+','A-','B+','B-','AB+','AB-','O+','O-'];
export function institutionMobile(value){
 if(typeof value!=='string')return undefined;
 if(!value.trim())return null;
 const clean=value.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u061c\ufeff]/g,'').replace(/[\u2010-\u2015\u2212]/g,'-');
 if(!clean.trim())return undefined;
 const normalized=phone(clean);
 return /^\+8801[3-9][0-9]{8}$/.test(normalized)?normalized:undefined;
}
export function validateStudent(b,today=bangladeshToday()){
 if(!b||typeof b!=='object')return null;
 const name=text(b.name,150),father=text(b.father,150),mother=text(b.mother,150),address=text(b.address,700),guardian_phone=phone(b.guardian_phone),whatsapp=b.whatsapp==null||String(b.whatsapp).trim()===''?null:phone(b.whatsapp);
 if(!name||!father||!mother||!address||!guardian_phone||(b.whatsapp&&String(b.whatsapp).trim()&&!whatsapp)||!validDate(b.birth_date)||!validDate(b.admission_date)||b.birth_date>b.admission_date||b.admission_date>today||!studentStatuses.includes(b.status))return null;
 const blood=b.blood_group===''?null:b.blood_group;
 if(blood!==undefined&&blood!==null&&!bloodGroups.includes(blood))return null;
 return {...(blood===undefined?{}:{blood_group:blood}),name,father,mother,address,guardian_phone,whatsapp,birth_date:b.birth_date,admission_date:b.admission_date,status:b.status};
}
export function validateYear(b){const name=text(b?.name,40);if(!name||!validDate(b.start_date)||!validDate(b.end_date)||b.start_date>b.end_date)return null;return {name,start_date:b.start_date,end_date:b.end_date};}
export function imageType(bytes){if(bytes.length>=12&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';if(bytes.length>=24&&[137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x))return 'image/png';if(bytes.length>=16&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'image/webp';return null;}
export const photoPath=(id,path)=>isUuid(id)&&typeof path==='string'&&new RegExp('^'+id+'/[0-9a-f-]{36}\\.(jpg|png|webp)$','i').test(path);
export const safeSearch=v=>typeof v==='string'?v.trim().slice(0,100).replace(/[\\%_]/g,c=>'\\'+c):'';
export function pageNumber(v){const n=Number(v);return Number.isSafeInteger(n)&&n>0?Math.min(n,10000):1;}

export function defaultYear(years,today=bangladeshToday()){return years.find(y=>y.status==='active'&&y.start_date<=today&&y.end_date>=today)||years.find(y=>y.status==='active')||years[0]||null;}

export function studentCodeForSearch(value){
 const digits=asciiDigits(value).trim().match(/^(?:st[ -]?)?(\d+)$/i)?.[1]?.replace(/^0+/,'');
 return digits?'ST-'+digits.padStart(4,'0'):null;
}
export function studentMatches(row,value){
 const code=studentCodeForSearch(value);
 const id=row.student_code??row.student_id;
 if(code)return id===code;
 const q=asciiDigits(value).trim().toLowerCase();
 return [id,row.student_name??row.name].some(v=>asciiDigits(v).toLowerCase().includes(q));
}
