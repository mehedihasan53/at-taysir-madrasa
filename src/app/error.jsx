'use client';
import {L} from '@/components/Locale';

import Link from 'next/link';
export default function ErrorPage({reset}){return <main className="w sec"><h1><L text={"সার্ভারে সমস্যা হয়েছে"}/></h1><p><L text={"ডাটাবেস বা সার্ভার configuration যাচাই করুন, অথবা আবার চেষ্টা করুন।"}/></p><button className="btn p" onClick={()=>reset()}><L text={"আবার চেষ্টা করুন"}/></button> <Link href="/"><L text={"ওয়েবসাইটে ফিরুন"}/></Link></main>}
