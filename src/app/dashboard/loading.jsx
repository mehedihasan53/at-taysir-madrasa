'use client';
import {usePathname} from 'next/navigation';
import {L} from '@/components/Locale';
export default function Loading(){const path=usePathname();return <div role="status" aria-live="polite"><h2><L text={"তথ্য লোড হচ্ছে…"}/></h2>{["/dashboard","/dashboard/finance"].includes(path)&&<div className="dash-stats">{[1,2,3,4].map(i=><div className="dash-skeleton" key={i}/>)}</div>}<div aria-hidden="true" className={/new|edit|enroll|exams/.test(path)?"loading-fields":"loading-rows"}>{[1,2,3,4,5,6].map(i=><div className="dash-skeleton" key={i}/>)}</div></div>}
