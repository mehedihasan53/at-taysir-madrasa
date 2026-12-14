'use client';
import {B,L} from '@/components/Locale';

import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import AuthFrame,{AuthField,AuthIcon,GoogleMark} from '@/components/AuthFrame';
import {browserLocalPersistence,browserSessionPersistence,onAuthStateChanged,setPersistence,signInWithEmailAndPassword,signInWithPopup,GoogleAuthProvider,signOut} from 'firebase/auth';
import {clientAuth} from '@/lib/firebase-client';
function loginErrorMessage(error){
 if(error.message==='limited')return 'অনেকবার চেষ্টা করা হয়েছে। পরে আবার চেষ্টা করুন।';
 if(error.message==='unavailable')return 'সার্ভার বা ডাটাবেস এখন পাওয়া যাচ্ছে না। কিছুক্ষণ পর চেষ্টা করুন।';
 if(error.message==='network')return 'নেটওয়ার্ক সমস্যা হয়েছে। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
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
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[remember,setRemember]=useState(false);
 const rememberRef=useRef(false),manualLogin=useRef(false),restoreAttempted=useRef(false);
 function updateRemember(value){
  try{localStorage.setItem('madrasa-remember-me',String(value))}
  catch{setError('মনে রাখার সেটিং সংরক্ষণ করা যায়নি।');return}
  rememberRef.current=value;setRemember(value);setError('');
 }
 async function openSession(user,rememberMe){
  const request=async()=>fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:await user.getIdToken(true),rememberMe})});
  let r;
  try{r=await request()}catch{throw new Error('network')}
  let result;
  try{result=await r.json()}catch{throw new Error('server')}
  if(r.ok&&result.refresh){
   try{r=await request();result=await r.json()}catch{throw new Error('network')}
  }
  if(!r.ok||result.ok!==true)throw new Error(r.status===403?'denied':r.status===503?'unavailable':r.status===429?'limited':'server');
 }
 useEffect(()=>{
  let savedRemember=false;
  try{savedRemember=localStorage.getItem('madrasa-remember-me')==='true'}
  catch{setError('মনে রাখার সেটিং পড়া যায়নি।')}
  rememberRef.current=savedRemember;setRemember(savedRemember);
  try{
   const auth=clientAuth();
   return onAuthStateChanged(auth,user=>{
    if(!user||manualLogin.current||restoreAttempted.current)return;
    restoreAttempted.current=true;
    setBusy(true);setError('');
    openSession(user,rememberRef.current).then(()=>location.assign('/dashboard')).catch(async e=>{
     if(!['network','unavailable'].includes(e.message))await signOut(auth).catch(()=>{});
     setError(loginErrorMessage(e));
    }).finally(()=>setBusy(false));
   });
  }catch(e){setError(loginErrorMessage(e));}
 },[]);
 async function login(method,data){
  manualLogin.current=true;setBusy(true);setError('');let auth;
  try{
   auth=clientAuth();
   await setPersistence(auth,rememberRef.current?browserLocalPersistence:browserSessionPersistence);
   const {user}=method==='google'?await signInWithPopup(auth,new GoogleAuthProvider()):await signInWithEmailAndPassword(auth,data.get('email'),data.get('password'));
   await openSession(user,rememberRef.current);location.assign('/dashboard');
  }catch(e){if(auth)await signOut(auth).catch(()=>{});setError(loginErrorMessage(e));}
  finally{manualLogin.current=false;setBusy(false)}
 }
 return <AuthFrame mode="login"><form method="post" className="auth-form auth-form-login" onSubmit={e=>{e.preventDefault();login('email',new FormData(e.currentTarget))}}>
  <AuthField id="login-email" label="ইমেইল" icon="mail" name="email" type="email" autoComplete="username" placeholder="ইমেইল লিখুন" placeholderEn="Enter your email" required disabled={busy}/>
  <AuthField id="login-password" label="পাসওয়ার্ড" icon="lock" name="password" type="password" autoComplete="current-password" placeholder="পাসওয়ার্ড লিখুন" placeholderEn="Enter your password" required disabled={busy}/>
  <div className="auth-form-options auth-login-options"><label className="auth-remember"><input type="checkbox" checked={remember} onChange={e=>updateRemember(e.target.checked)} disabled={busy}/><span><B bn="আমাকে মনে রাখুন" en="Remember me"/></span></label><Link className="auth-text-link" href="/reset-password"><L text="পাসওয়ার্ড ভুলে গেছেন?"/></Link></div>
  {error&&<p className="auth-feedback auth-feedback-error" role="alert"><L text={error}/></p>}
  <button className="auth-submit" disabled={busy}><span><L text={busy?'অপেক্ষা করুন…':'লগইন'}/></span><AuthIcon name="arrow"/></button>
  <div className="auth-divider"><span><B bn="অথবা" en="OR"/></span></div>
  <button type="button" className="auth-google-button" disabled={busy} onClick={()=>login('google')}><GoogleMark/><span><L text="Google দিয়ে লগইন"/></span></button>
  <p className="auth-switch-prompt"><span><B bn="অ্যাকাউন্ট নেই?" en="New to the portal?"/></span> <Link href="/register"><L text="নতুন অ্যাকাউন্টের আবেদন করুন"/></Link></p>
 </form></AuthFrame>
}
