import {isUuid,validDate,bangladeshToday} from './student-policy.mjs';
export const canTrackHifz=role=>['super_admin','admin','teacher'].includes(role);
export const canManageHifz=role=>['super_admin','admin'].includes(role);
export const hifzFields=['sabak','sabki','amukhta','notes'];
const clean=(v,max)=>typeof v==='string'&&v.trim().length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)?v.trim():null;
const version=v=>typeof v==='string'&&v.length<=40&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v));
export function hifzDate(v,today=bangladeshToday()){return validDate(v)&&v<=today?v:today;}
export function validateHifz(input,today=bangladeshToday()){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const {action}=input;
 if(action==='membership')return isUuid(input.student_id)&&typeof input.enabled==='boolean'&&((input.version===null&&input.enabled)||version(input.version))?{action,data:{student_id:input.student_id,enabled:input.enabled,version:input.version}}:null;
 if(action==='archive'){const reason=clean(input.reason,300);return isUuid(input.id)&&version(input.version)&&reason?{action,data:{id:input.id,version:input.version,reason}}:null;}
 if(action!=='save'||!isUuid(input.enrollment_id)||!validDate(input.recorded_on)||input.recorded_on>today||!(input.version===null||version(input.version)))return null;
 const details={};for(const key of hifzFields){const v=clean(input.details?.[key],key==='notes'?1000:300);if(v===null)return null;details[key]=v;}
 if(!hifzFields.some(k=>details[k]))return null;
 return {action,data:{enrollment_id:input.enrollment_id,recorded_on:input.recorded_on,version:input.version,details}};
}
