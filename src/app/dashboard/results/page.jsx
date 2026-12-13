import Link from 'next/link';
import {redirect} from 'next/navigation';
import {requireUser} from '@/lib/require-admin';
import {B} from '@/components/Locale';
export default async function Page({searchParams}) {
 await requireUser();
 const params=await searchParams;
 if(typeof params.exam==='string'&&typeof params.class==='string')redirect('/dashboard/results/database?'+new URLSearchParams({exam:params.exam,class:params.class}));
 return <><div className="dash-panel"><h1><B bn="রেজাল্ট জেনারেটর" en="Result generator"/></h1><p><B bn="আগের রেজাল্ট শিট মেকার — মূল ফর্ম, হিসাব ও PDF অপরিবর্তিত। এখানে দেওয়া তথ্য ডাটাবেজে সংরক্ষণ হয় না।" en="Original result sheet maker — unchanged form, calculations and PDF. Entries here are not saved to the database."/></p><div className="dash-actions"><a className="dash-button primary" href="/dashboard/results/original" target="_blank" rel="noopener noreferrer"><B bn="পূর্ণ স্ক্রিনে খুলুন (প্রিন্ট/PDF)" en="Open full screen (Print/PDF)"/></a><Link className="dash-button" href="/dashboard/results/database"><B bn="ডাটাবেজ রেজাল্ট ও প্রকাশ" en="Database results & publication"/></Link></div></div><iframe title="Original Madrasa Result Generator" src="/dashboard/results/original" style={{display:'block',width:'100%',height:'max(760px, 82vh)',border:0,borderRadius:12,background:'#fff'}}/></>;
}
