import {L} from '@/components/Locale';
import Link from 'next/link';export default function Missing(){return <div className="dash-empty"><h1><L text={"তথ্য পাওয়া যায়নি"}/></h1><p><L text={"শিক্ষার্থী অথবা পেজটি বিদ্যমান নেই।"}/></p><Link className="dash-button primary" href="/dashboard/students"><L text={"শিক্ষার্থী তালিকা"}/></Link></div>}
