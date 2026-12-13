'use client';
import {useState} from 'react';import {useLocale,B} from './Locale';
export default function ResultFilter({options,exam,classId,path}){
 const {t,pick}=useLocale(),[klass,setKlass]=useState(classId||''),[chosen,setChosen]=useState(exam||'');
 const exams=options.exams.filter(e=>options.pairs.some(p=>p.exam_id===e.id&&p.class_id===klass));
 return <form method="get" action={path} className="dash-filter result-no-print"><label><B bn="১. ক্লাস" en="1. Class"/><select name="class" required value={klass} onChange={e=>{setKlass(e.target.value);setChosen('')}}><option value="">{pick('ক্লাস নির্বাচন করুন','Select class')}</option>{options.classes.map(c=><option key={c.id} value={c.id}>{t(c.name)}</option>)}</select></label><label><B bn="২. পরীক্ষা" en="2. Exam"/><select name="exam" required value={chosen} disabled={!klass} onChange={e=>setChosen(e.target.value)}><option value="">{pick('পরীক্ষা নির্বাচন করুন','Select exam')}</option>{exams.map(e=><option key={e.id} value={e.id}>{e.name} · {e.academic_years?.name} · {t(e.status==='active'?'সক্রিয়':'প্রকাশিত')}</option>)}</select></label><button className="dash-button primary" disabled={!klass||!exams.some(e=>e.id===chosen)}><B bn="দেখুন" en="View"/></button></form>
}
