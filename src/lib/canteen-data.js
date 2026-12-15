import {studentCodeForSearch} from './student-policy.mjs';
import 'server-only';
import {db,checked} from './db';
import {academicLists} from './academic-data';
import {bangladeshToday,isUuid,pageNumber,safeSearch,asciiDigits} from './student-policy.mjs';
import {monthValue,rollValue} from './canteen-policy.mjs';
const size=25;
async function paged(query,page){const r=await query.range((page-1)*size,page*size-1);if(r.error?.code==='PGRST103'&&page>1)return {rows:[],count:r.count??0};return {rows:checked(r),count:r.count??0};}
export async function canteenOverview(p={}){const month=monthValue(p.month,bangladeshToday()),q=typeof p.q==='string'?p.q.trim().slice(0,100):'',by=['name','id','roll'].includes(p.by)?p.by:'name',page=pageNumber(p.page),reportPage=pageNumber(p.reportPage);const {classes}=await academicLists(),classId=classes.some(c=>c.id===p.class)?p.class:'';
 let search=db().from('canteen_student_directory').select('*',{count:'exact'});if(classId)search=search.eq('class_id',classId);const code=by!=='roll'&&studentCodeForSearch(q);if(code)search=search.eq('student_code',code);else if(q){if(by==='roll'){const roll=rollValue(q);search=search.eq('roll',roll??-1);}else search=search.ilike(by==='id'?'student_code':'student_name','%'+safeSearch(by==='id'?asciiDigits(q):q)+'%');}
 let report=db().from('canteen_monthly_balances').select('*',{count:'exact'}).eq('month',month);if(code)report=report.eq('student_code',code);
 const [directory,monthly]=await Promise.all([paged(search.order('student_name').order('student_id'),page),paged(report.order('student_name').order('student_id'),reportPage)]);
 const ids=directory.rows.map(s=>s.student_id),totals=ids.length?checked(await db().from('canteen_student_totals').select('student_id,balance').in('student_id',ids)):[];const map=new Map(totals.map(t=>[t.student_id,t.balance]));
 return {month,q,by,classId,classes,page,reportPage,directory:{...directory,rows:directory.rows.map(s=>({...s,balance:map.get(s.student_id)??0}))},monthly};}
export async function canteenStudent(id,p={}){if(!isUuid(id))return null;const student=checked(await db().from('canteen_student_directory').select('*').eq('student_id',id).maybeSingle());if(!student)return null;const month=monthValue(p.month,bangladeshToday()),page=pageNumber(p.page),invoicePage=pageNumber(p.invoicePage);
 const [total,monthly,charges,invoiceRows]=await Promise.all([
 db().from('canteen_student_totals').select('*').eq('student_id',id).maybeSingle().then(checked),db().from('canteen_monthly_balances').select('*').eq('student_id',id).eq('month',month).maybeSingle().then(checked),paged(db().from('canteen_charge_history').select('id,invoice_id,amount,note,purchased_on,recorded_at,status,void_reason,class_name,roll',{count:'exact'}).eq('student_id',id).eq('billing_period',month).order('recorded_at',{ascending:false}).order('id'),page),
 paged(db().from('canteen_student_invoices').select('*',{count:'exact'}).eq('student_id',id).order('billing_period',{ascending:false}).order('created_at',{ascending:false}).order('id'),invoicePage)]);
 return {student,month,page,invoicePage,total:total||{billed:0,paid:0,balance:0},monthly:monthly||{billed:0,paid:0,balance:0},charges,invoiceRows};}
export async function studentCanteenBalance(id){if(!isUuid(id))return 0;const r=checked(await db().from('canteen_student_totals').select('balance').eq('student_id',id).maybeSingle());return r?.balance??0;}
