'use client';
import {L} from '@/components/Locale';
import Link from 'next/link';export default function DashboardError({reset}){return <div className="dash-panel dash-empty"><h1><L text={"ড্যাশবোর্ড এখন পাওয়া যাচ্ছে না"}/></h1><p><L text={"সার্ভার অথবা ডাটাবেস সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।"}/></p><div className="dash-actions"><button className="dash-button primary" onClick={()=>reset()}><L text={"আবার চেষ্টা করুন"}/></button><Link className="dash-button" href="/"><L text={"ওয়েবসাইটে ফিরে যান"}/></Link></div></div>}
