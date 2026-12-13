import {GRADING_SCALE,SUBJECTS_BY_CLASS,EXAM_OPTIONS} from '../../reference/result-generator/src/data/madrasahData.js';
import {calculateResult} from '../../reference/result-generator/src/utils/calculations.js';
import {calculateResults} from './result-policy.mjs';
export const ORIGINAL_SCALE_NAME='At-Taysir Original GPA';
export const ORIGINAL_SCALE_VERSION=1;
export const originalExamNames=EXAM_OPTIONS;
export const originalClassSubjects=Object.fromEntries(['play','nursery','1','2','3','4','5'].map((code,i)=>[code,Object.values(SUBJECTS_BY_CLASS)[i]]));
export function originalRulesMatch(subjects,bands,classCode){
 const expected=originalClassSubjects[classCode];
 return !!expected&&subjects.length===expected.length&&new Set(subjects.map(s=>s.name)).size===expected.length&&subjects.every(s=>expected.includes(s.name)&&Number(s.maximum_marks)===100&&Number(s.pass_marks)===33)&&bands.length===GRADING_SCALE.length&&GRADING_SCALE.every(g=>bands.some(b=>Number(b.min_percent)===g.minimum&&b.label===g.grade&&b.grade_point!=null&&Number(b.grade_point)===g.points));
}
export function databaseResults(data){
 const rows=calculateResults(data.roster,data.subjects,data.marks,data.bands);
 if(!data.originalRules||!originalRulesMatch(data.subjects,data.bands,data.klass.code))return rows.map(r=>({...r,gpa:null}));
 return rows.map(r=>{
  if(!r.complete)return {...r,grade:null,gpa:null,details:r.details.map(d=>({...d,points:null}))};
  const names=originalClassSubjects[data.klass.code];
  const byName=Object.fromEntries(r.details.map(d=>[d.name,{obtained:d.absent?0:d.score,maximum:d.highest??0}]));
  const legacy=calculateResult(names,byName);
  return {...r,grade:null,gpa:legacy.gpa,passed:legacy.passed,details:legacy.rows.map(l=>{const d=r.details.find(x=>x.name===l.subject);return {...d,grade:l.grade,points:l.points};})};
 });
}
