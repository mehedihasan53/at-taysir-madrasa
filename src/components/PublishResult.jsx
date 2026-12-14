'use client';
import ConfirmAction from './ConfirmAction';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {B,useLocale} from './Locale';
export default function PublishResult({exam}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');const router=useRouter(),{pick,t}=useLocale();
 if(exam.status!=='active')return null;
 async function publish(){if(busy)return;setBusy(true);setError('');try{const res=await fetch('/api/results/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'publish',exam_id:exam.id,confirmed_rules:true})});const data=await res.json();if(!res.ok)throw Error(data.error||'Database operation failed.');router.refresh();}catch(e){setError(e.message||'Server unavailable.');}finally{setBusy(false);}}
 return <section className="dash-panel result-no-print"><p><B bn="এটি সম্পূর্ণ পরীক্ষার ডাটাবেজ রেজাল্ট প্রকাশ করে; পুরোনো standalone মেকারের PDF প্রকাশ নয়।" en="This publishes database results for the entire exam, not PDFs from the original standalone maker."/></p><ConfirmAction className="dash-button primary" busy={busy} description={pick('ডাটাবেজের হিসাবের নিয়ম অনুমোদিত কি? সব ক্লাসের নম্বর সম্পূর্ণ হলে প্রকাশ হবে এবং সম্পাদনা লক হবে।','Are the database calculation rules approved? Publishing requires complete marks in every class and locks edits.')} onConfirm={publish}><B bn="রেজাল্ট প্রকাশ" en="Publish results"/></ConfirmAction>{error&&<p role="alert" className="dash-alert">{t(error)}</p>}</section>;
}
