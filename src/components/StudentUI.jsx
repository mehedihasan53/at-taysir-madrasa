import {LocalDate} from '@/components/Locale';
import {L} from '@/components/Locale';
import Link from 'next/link';import {statusLabels} from '@/lib/student-policy.mjs';
export const bn=n=>new Intl.NumberFormat('bn-BD').format(n);
export function DateLabel({value}){return <LocalDate value={value}/>}
export function Status({value}){return <span className={'dash-status '+value}><L text={statusLabels[value]||({pending:'অপেক্ষমাণ',inactive:'নিষ্ক্রিয়',rejected:'প্রত্যাখ্যাত'}[value])||value}/></span>}
export function Heading({title,subtitle,action}){return <div className="dash-heading"><div><h1><L text={title}/></h1><p><L text={subtitle}/></p></div>{action}</div>}
export function Empty({title,body,href,label}){return <div className="dash-empty"><strong><L text={title}/></strong><p><L text={body}/></p>{href&&<Link className="dash-button primary" href={href}><L text={label}/></Link>}</div>}
