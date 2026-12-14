'use client';
import {B,L} from '@/components/Locale';

import {useState} from 'react';
import Link from 'next/link';
import AuthFrame,{AuthField,AuthIcon,GoogleMark} from '@/components/AuthFrame';
import {signInWithEmailAndPassword,signInWithPopup,GoogleAuthProvider,signOut,sendPasswordResetEmail} from 'firebase/auth';
import {clientAuth} from '@/lib/firebase-client';
function loginErrorMessage(error){
 if(error.message==='limited')return 'অনেকবার চেষ্টা করা হয়েছে। পরে আবার চেষ্টা করুন।';
 if(error.message==='unavailable')return 'সার্ভার বা ডাটাবেস এখন পাওয়া যাচ্ছে না। কিছুক্ষণ পর চেষ্টা করুন।';
 if(error.message==='denied')return 'অ্যাকাউন্ট অনুমোদিত নয় অথবা ইমেইল যাচাই করা হয়নি।';
 if(error.code==='auth/popup-closed-by-user')return 'Google লগইন বাতিল হয়েছে।';
 if(error.code==='auth/popup-blocked')return 'Google লগইনের popup browser-এ blocked হয়েছে। Popup অনুমতি দিয়ে আবার চেষ্টা করুন।';
 if(error.code==='auth/unauthorized-domain')return 'এই localhost domain Firebase-এ authorized নয়। Firebase Console-এ localhost যোগ করুন।';
 if(error.code==='auth/operation-not-allowed')return 'Firebase Console-এ Email/Password sign-in চালু নেই।';
 if(['auth/invalid-credential','auth/wrong-password','auth/user-not-found'].includes(error.code))return 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।';
 if(error.code==='auth/network-request-failed')return 'নেটওয়ার্ক সমস্যা হয়েছে। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
 return 'লগইন সম্ভব হয়নি। অ্যাকাউন্ট ও সার্ভার সেটআপ যাচাই করুন।';
}
export default function Login(){
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 async function reset(form){const email=form?.elements?.email?.value?.trim();if(!email||!form.elements.email.checkValidity()){setError('সঠিক ইমেইল লিখুন।');return;}setBusy(true);setError('');setNotice('');try{await sendPasswordResetEmail(clientAuth(),email);setNotice('অ্যাকাউন্ট থাকলে পাসওয়ার্ড পরিবর্তনের লিংক ইমেইলে পাঠানো হবে।');}catch(e){if(e.code==='auth/user-not-found')setNotice('অ্যাকাউন্ট থাকলে পাসওয়ার্ড পরিবর্তনের লিংক ইমেইলে পাঠানো হবে।');else setError('রিকোয়েস্ট সম্পন্ন হয়নি। পরে চেষ্টা করুন।');}finally{setBusy(false);}}
 async function login(method,data){
  setBusy(true);setError('');setNotice('');let auth;
  try{
   auth=clientAuth();
   const {user}=method==='google'?await signInWithPopup(auth,new GoogleAuthProvider()):await signInWithEmailAndPassword(auth,data.get('email'),data.get('password'));
   const openSession=async()=>fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:await user.getIdToken(true)})});
   let r=await openSession(), result=await r.json();
   if(r.ok&&result.refresh){r=await openSession();result=await r.json();}
   if(!r.ok||result.ok!==true)throw new Error(r.status===403?'denied':r.status===503?'unavailable':r.status===429?'limited':'server');
   await signOut(auth).catch(()=>{});location.assign('/dashboard');
  }catch(e){if(auth)await signOut(auth).catch(()=>{});setError(loginErrorMessage(e));}
  finally{setBusy(false)}
 }
 return <AuthFrame mode="login"><form method="post" className="auth-form auth-form-login" onSubmit={e=>{e.preventDefault();login('email',new FormData(e.currentTarget))}}>
  <AuthField id="login-email" label="ইমেইল" icon="mail" name="email" type="email" autoComplete="username" required disabled={busy}/>
  <AuthField id="login-password" label="পাসওয়ার্ড" icon="lock" name="password" type="password" autoComplete="current-password" required disabled={busy}/>
  <div className="auth-form-options"><button type="button" className="auth-text-button" disabled={busy} onClick={e=>reset(e.currentTarget.form)}><L text="পাসওয়ার্ড ভুলে গেছেন?"/></button></div>
  {error&&<p className="auth-feedback auth-feedback-error" role="alert"><L text={error}/></p>}{notice&&<p className="auth-feedback auth-feedback-success" role="status"><L text={notice}/></p>}
  <button className="auth-submit" disabled={busy}><span><L text={busy?'অপেক্ষা করুন…':'লগইন'}/></span><AuthIcon name="arrow"/></button>
  <div className="auth-divider"><span><B bn="অথবা" en="OR"/></span></div>
  <button type="button" className="auth-google-button" disabled={busy} onClick={()=>login('google')}><GoogleMark/><span><L text="Google দিয়ে লগইন"/></span></button>
  <p className="auth-switch-prompt"><span><B bn="অ্যাকাউন্ট নেই?" en="New to the portal?"/></span> <Link href="/register"><L text="নতুন অ্যাকাউন্টের আবেদন করুন"/></Link></p>
 </form></AuthFrame>
}
