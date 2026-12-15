import {studentCodeForSearch} from './student-policy.mjs';
import 'server-only';
import {db,checked} from './db';
import {isUuid,safeSearch,pageNumber,studentStatuses,photoPath,asciiDigits,defaultYear} from './student-policy.mjs';
export async function getOptions(){const [c,y]=await Promise.all([db().from('classes').select('id,name,code,status').order('sort_order'),db().from('academic_years').select('id,name,start_date,end_date,status').order('start_date',{ascending:false})]);return {classes:checked(c),years:checked(y)};}
export async function getStudent(id){if(!isUuid(id))return null;const student=checked(await db().from('students').select('*,enrollments(id,class_id,academic_year_id,roll,status,classes(name),academic_years(name,start_date,status))').eq('id',id).maybeSingle());if(!student)return null;student.enrollments.sort((a,b)=>(b.academic_years?.start_date||'').localeCompare(a.academic_years?.start_date||''));return {...student,hasPhoto:photoPath(id,student.photo)};}
export const PAGE_SIZE=25;
export async function listStudents(filters){
 const {classes,years}=await getOptions(),year=years.find(y=>y.id===filters.year)||defaultYear(years),classId=classes.some(c=>c.id===filters.class)?filters.class:'',status=studentStatuses.includes(filters.status)?filters.status:'',q=typeof filters.q==='string'?filters.q.trim().slice(0,100):'',by=['name','student_id','guardian_phone'].includes(filters.by)?filters.by:'name',page=pageNumber(filters.page);
 if(!year)return {classes,years,year:null,rows:[],count:0,page:1,classId,status,q,by};
 let query=db().from('enrollments').select('id,roll,status,classes(name),students!inner(id,student_id,name,guardian_phone,status)',{count:'exact'}).eq('academic_year_id',year.id);
 if(classId)query=query.eq('class_id',classId);if(status)query=query.eq('students.status',status);const code=by!=='guardian_phone'&&studentCodeForSearch(q);if(code)query=query.eq('students.student_id',code);else if(q)query=query.ilike('students.'+by,'%'+safeSearch(by==='student_id'?asciiDigits(q):by==='guardian_phone'?asciiDigits(q).replace(/[\s()-]/g,''):q)+'%');
 const result=await query.order('class_id').order('roll').order('id').range((page-1)*PAGE_SIZE,page*PAGE_SIZE-1);if(result.error?.code==='PGRST103'&&page>1)return listStudents({...filters,page:1});const rows=checked(result);return {classes,years,year,rows,count:result.count??0,page,classId,status,q,by};
}
export async function dashboardData(owner){
 const count=async(table,filter)=>{let q=db().from(table).select('*',{count:'exact',head:true});if(filter)q=q.eq(...filter);const r=await q;checked(r);return r.count??0;};
 const [students,active,teachers,classes,pending,recent,logs,options]=await Promise.all([
 count('students'),count('students',['status','active']),count('teachers',['status','active']),count('classes',['status','active']),owner?count('users',['status','pending']):Promise.resolve(null),
 db().from('students').select('id,student_id,name,status,admission_date').order('created_at',{ascending:false}).limit(6).then(checked),
 owner?db().from('audit_logs').select('id,action,target,created_at').order('created_at',{ascending:false}).limit(6).then(checked):Promise.resolve([]),
 getOptions()]);
 const year=defaultYear(options.years),distribution=options.classes.filter(c=>c.status==='active');
 const classCounts=year?await Promise.all(distribution.map(async c=>{const r=await db().from('enrollments').select('id,students!inner(id)',{count:'exact',head:true}).eq('academic_year_id',year.id).eq('class_id',c.id).eq('status','active').eq('students.status','active');checked(r);return {...c,count:r.count??0};})):[];
 return {students,active,teachers,classes,pending,recent,logs,classCounts,year};
}
