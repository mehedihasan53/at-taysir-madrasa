'use client';
import {useState} from 'react';
import Link from 'next/link';
import {sendPasswordResetEmail} from 'firebase/auth';
import {clientAuth} from '@/lib/firebase-client';
import AuthFrame,{AuthField,AuthIcon} from '@/components/AuthFrame';
import {B,L} from '@/components/Locale';

const genericConfirmation='অ্যাকাউন্ট থাকলে পাসওয়ার্ড পরিবর্তনের লিংক ইমেইলে পাঠানো হবে।';

export default function ResetPassword(){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[sent,setSent]=useState(false);
 async function submit(event){
  event.preventDefault();
  const email=new FormData(event.currentTarget).get('email')?.toString().trim();
  if(!email||!event.currentTarget.elements.email.checkValidity()){
   setError('সঠিক ইমেইল লিখুন।');
   return;
  }
  setBusy(true);setError('');setSent(false);
  try{
   await sendPasswordResetEmail(clientAuth(),email);
   setSent(true);
  }catch(e){
   if(e.code==='auth/user-not-found')setSent(true);
   else if(e.code==='auth/invalid-email')setError('সঠিক ইমেইল লিখুন।');
   else if(e.code==='auth/too-many-requests')setError('অনেকবার চেষ্টা করা হয়েছে। একটু পরে আবার চেষ্টা করুন।');
   else if(e.code==='auth/network-request-failed')setError('নেটওয়ার্ক সমস্যা হয়েছে। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
   else setError('রিকোয়েস্ট সম্পন্ন হয়নি। পরে চেষ্টা করুন।');
  }finally{setBusy(false);}
 }
 return <AuthFrame mode="reset"><form method="post" className="auth-form auth-form-reset" onSubmit={submit}>
  <AuthField id="reset-email" label="ইমেইল" icon="mail" name="email" type="email" autoComplete="email" placeholder="আপনার ইমেইল লিখুন" placeholderEn="Enter your email" required disabled={busy}/>
  {error&&<p className="auth-feedback auth-feedback-error" role="alert"><L text={error}/></p>}
  {sent&&<p className="auth-feedback auth-feedback-success" role="status"><L text={genericConfirmation}/></p>}
  <button className="auth-submit" disabled={busy}><span><B bn={busy?'অপেক্ষা করুন…':'রিসেট লিংক পাঠান'} en={busy?'Please wait…':'Send reset link'}/></span><AuthIcon name="arrow"/></button>
  <p className="auth-switch-prompt"><Link href="/login"><L text="লগইন পেজে ফিরে যান"/></Link></p>
 </form></AuthFrame>;
}
