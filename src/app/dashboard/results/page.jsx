import '@/styles/results.css';
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {requireUser} from '@/lib/require-admin';
import {B} from '@/components/Locale';
export default async function Page({searchParams}) {
 await requireUser();
 const params=await searchParams;
 if(typeof params.exam==='string'&&typeof params.class==='string')redirect('/dashboard/results/database?'+new URLSearchParams({exam:params.exam,class:params.class}));
 return <><section className="dash-panel result-generator-intro"><h1><B bn="রেজাল্ট জেনারেটর" en="Result generator"/></h1><p><B bn="মূল রেজাল্ট শিট, হিসাব ও PDF layout অপরিবর্তিত। প্রিন্টের জন্য পূর্ণ স্ক্রিনে খুলুন। এখানে দেওয়া তথ্য ডাটাবেজে সংরক্ষণ হয় না।" en="The original result sheet, calculations and PDF layout are unchanged. Open full screen to print. Entries here are not saved to the database."/></p><div className="dash-actions"><a className="dash-button primary" href="/dashboard/results/original" target="_blank" rel="noopener noreferrer" aria-label="পূর্ণ স্ক্রিনে রেজাল্ট জেনারেটর খুলুন / Open result generator full screen"><B bn="পূর্ণ স্ক্রিনে খুলুন (প্রিন্ট/PDF)" en="Open full screen (Print/PDF)"/></a><Link className="dash-button" href="/dashboard/results/database"><B bn="ডাটাবেজ রেজাল্ট ও প্রকাশ" en="Database results & publication"/></Link></div></section><iframe className="result-generator-frame" title="Original Madrasa Result Generator" src="/dashboard/results/original" allowFullScreen/></>;
}

export const metadata={title:'ফলাফল · ড্যাশবোর্ড | Results · Dashboard | At-Taysir'};
