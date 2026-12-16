import {asciiDigits,isUuid,validDate,isAdminRole} from './student-policy.mjs';
export const canFinance=isAdminRole;
export const methods=['cash','bank','bkash','nagad','other'];
export function money(value){if(typeof value!=='string'&&typeof value!=='number')return null;const s=asciiDigits(value).trim();if(!/^\d{1,10}(\.\d{1,2})?$/.test(s))return null;const [a,b='']=s.split('.');const cents=Number(a)*100+Number(b.padEnd(2,'0'));return cents>0?`${Math.floor(cents/100)}.${String(cents%100).padStart(2,'0')}`:null;}
const text=(v,max,min=1)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(v)?v.trim():null;
export function validateFinance(b){if(!b||typeof b!=='object'||!b.data||typeof b.data!=='object')return null;const {action,data:d}=b;let data;
 if(action==='salary'){
 const amount=money(d.amount),month=billingPeriod('monthly',d.month);
 if(!isUuid(d.teacher)||!month||!amount)return null;
 data={teacher:d.teacher,month,amount};
 }else if(action==='salary_payment'){
 const amount=money(d.amount);
 if(!money(d.expected_due)||!isUuid(d.salary)||!amount||!isUuid(d.request_id)||!methods.includes(d.method))return null;
 data={expected_due:money(d.expected_due),salary:d.salary,amount,method:d.method,request_id:d.request_id};
 }else if(action==='rate'||action==='invoice'){
  const amount=money(d.amount);if(![d.year_id,d.class_id,d.fee_type_id].every(isUuid)||!amount)return null;data={year_id:d.year_id,class_id:d.class_id,fee_type_id:d.fee_type_id,amount};
  if(action==='invoice'){const period=typeof d.period==='string'?text(asciiDigits(d.period),60):null;if(!period||!Array.isArray(d.enrollment_ids)||d.enrollment_ids.length<1||d.enrollment_ids.length>200||!d.enrollment_ids.every(isUuid)||new Set(d.enrollment_ids).size!==d.enrollment_ids.length||d.due_date&&!validDate(d.due_date))return null;Object.assign(data,{period,due_date:d.due_date||null,enrollment_ids:d.enrollment_ids});}
 }else if(action==='payment'||action==='cash'||action==='fund'){
  const amount=money(d.amount);if(!amount||!isUuid(d.request_id)||!methods.includes(d.method))return null;data={amount,request_id:d.request_id,method:d.method};
  if(action==='payment'){const reference=d.reference==null||d.reference===''?null:text(d.reference,120);if(!isUuid(d.invoice_id)||(d.reference&&reference===null))return null;Object.assign(data,{invoice_id:d.invoice_id,reference});}
  else{const category=text(d.category,100),description=text(d.description,300);if(!['income','expense'].includes(d.kind)||!category||!description)return null;if(action==='fund'){data.fund=text(d.fund,80);if(!data.fund)return null;}Object.assign(data,{kind:d.kind,category,description});}
 }else if(['void_invoice','void_payment','void_cash'].includes(action)){const reason=text(d.reason,300,3);if(!isUuid(d.id)||!reason)return null;data={id:d.id,reason};}else return null;
 return {action,data};}
export function billingPeriod(code,value){const s=asciiDigits(value).trim();return code==='admission'?'admission':['monthly','canteen_arrears'].includes(code)?(/^\d{4}-(0[1-9]|1[0-2])$/.test(s)?s:null):text(s,60);}
export function dateRange(from,to,today){const fallback={from:today.slice(0,7)+'-01',to:today};if(!validDate(from)||!validDate(to)||from>to||(Date.parse(to)-Date.parse(from))/86400000>366)return fallback;return {from,to};}
