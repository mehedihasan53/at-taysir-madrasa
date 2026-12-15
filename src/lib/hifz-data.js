import {studentCodeForSearch} from './student-policy.mjs';
import {asciiDigits as studentDigits} from './student-policy.mjs';
import 'server-only';
import {db,checked} from './db';
import {academicLists} from './academic-data';
import {defaultYear,isUuid,pageNumber,safeSearch,bangladeshToday,validDate} from './student-policy.mjs';
import {hifzDate} from './hifz-policy.mjs';
const size=25;
async function paged(query,page){const r=await query.range((page-1)*size,page*size-1);if(r.error?.code==='PGRST103'&&page>1)return {rows:[],count:r.count??0};return {rows:checked(r),count:r.count??0};}
export async function hifzOverview(p,admin){const options=await academicLists(),year=options.years.find(y=>y.id===p.year)||defaultYear(options.years),classId=options.classes.some(c=>c.id===p.class)?p.class:'',date=hifzDate(p.date),page=pageNumber(p.page),q=typeof p.q==='string'?p.q.trim().slice(0,100):'',mode=admin&&p.mode==='all'?'all':'members',by=p.by==='id'?'id':'name';
 const base={...options,year,classId,date,page,q,mode,by,rows:[],count:0};if(!year)return base;
 let query=db().from('hifz_directory').select('*',{count:'exact'}).eq('academic_year_id',year.id);if(classId)query=query.eq('class_id',classId);if(mode==='members')query=query.eq('member_status','active');const code=studentCodeForSearch(q);if(code)query=query.eq('student_code',code);else if(q)query=query.ilike(by==='id'?'student_code':'student_name','%'+safeSearch(by==='id'?studentDigits(q):q)+'%');
 const roster=await paged(query.order('class_id').order('roll').order('enrollment_id'),page),ids=roster.rows.map(s=>s.enrollment_id);
 const records=ids.length?checked(await db().from('hifz_progress').select('id,enrollment_id,details,updated_at').eq('recorded_on',date).eq('status','active').in('enrollment_id',ids)):[];
 const map=new Map(records.map(r=>[r.enrollment_id,r]));
 return {...base,...roster,rows:roster.rows.map(s=>({...s,record:map.get(s.enrollment_id)||null,canRecord:s.eligible&&s.member_status==='active'&&s.start_date<=date&&s.end_date>=date&&s.admission_date<=date}))};
}
export async function hifzHistory(id,p,admin){if(!isUuid(id))return null;const member=checked(await db().from('hifz_members').select('student_id,status').eq('student_id',id).maybeSingle());
 if(!admin&&member?.status!=='active')return null;
 const student=checked(await db().from('students').select('id,name,student_id').eq('id',id).maybeSingle());if(!student)return null;
 const today=bangladeshToday(),month=typeof p.month==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month)&&validDate(p.month+'-01')&&p.month<=today.slice(0,7)?p.month:today.slice(0,7),start=month+'-01',end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10),page=pageNumber(p.page);
 let query=db().from('hifz_history').select('id,class_name,year_name,roll,recorded_on,details,status,archive_reason,updated_at',{count:'exact'}).eq('student_id',id).gte('recorded_on',start).lt('recorded_on',end);if(!admin)query=query.eq('status','active');
 const [history,active]=await Promise.all([paged(query.order('recorded_on',{ascending:false}).order('id'),page),db().from('hifz_history').select('id',{count:'exact',head:true}).eq('student_id',id).eq('status','active').gte('recorded_on',start).lt('recorded_on',end)]);checked(active);return {student,member,month,page,activeCount:active.count??0,...history};}
