'use client';
import {useEffect,useState} from 'react';
import {onAuthStateChanged,signOut} from 'firebase/auth';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {navigation} from '../data/navigation';
import {B,L,LocalElement} from '@/components/Locale';
import {clientAuth} from '@/lib/firebase-client';
import {createServerSession,readServerSession} from '@/lib/session-client.mjs';
import Logo from './Logo';
import {LanguageToggle} from './Locale';
import ThemeToggle from './ThemeToggle';
import Logout from './Logout';

const authRoutes=new Set(['/login','/register','/reset-password']);

export default function Header(){
 const [open,setOpen]=useState(false),[sessionStatus,setSessionStatus]=useState('checking');
 const pathname=usePathname();

 useEffect(()=>setOpen(false),[pathname]);

 useEffect(()=>{
  let active=true,revision=0,auth;
  try{auth=clientAuth()}catch{
   readServerSession().then(authenticated=>{
    if(active)setSessionStatus(authenticated?'authenticated':'anonymous');
   }).catch(()=>{
    if(active)setSessionStatus('unavailable');
   });
   return ()=>{active=false};
  }

  const synchronize=async user=>{
   const attempt=++revision,isCurrent=()=>active&&attempt===revision;
   try{
    if(await readServerSession()){
     if(isCurrent())setSessionStatus('authenticated');
     return;
    }
    if(!user||authRoutes.has(pathname)){
     if(isCurrent())setSessionStatus('anonymous');
     return;
    }
    let rememberMe=false;
    try{rememberMe=localStorage.getItem('madrasa-remember-me')==='true'}catch{
     if(isCurrent())setSessionStatus('unavailable');
     return;
    }
    await createServerSession(user,rememberMe);
    if(isCurrent())setSessionStatus('authenticated');
   }catch(error){
    if(!isCurrent())return;
    if(error.message==='denied'||error.message==='invalid'){
     try{await signOut(auth)}catch{
      if(isCurrent())setSessionStatus('unavailable');
      return;
     }
     if(isCurrent())setSessionStatus('anonymous');
     return;
    }
    setSessionStatus(current=>current==='authenticated'||user?'authenticated':'unavailable');
   }
  };

  const unsubscribe=onAuthStateChanged(auth,user=>{void synchronize(user)});
  const revalidate=()=>{if(document.visibilityState==='visible')void synchronize(auth.currentUser)};
  window.addEventListener('focus',revalidate);
  document.addEventListener('visibilitychange',revalidate);
  return ()=>{
   active=false;
   unsubscribe();
   window.removeEventListener('focus',revalidate);
   document.removeEventListener('visibilitychange',revalidate);
  };
 },[pathname]);

 return <>
  <div className="bar"><L text="ভর্তি চলছে —"/> <a href="tel:01766522844"><L text="০১৭৬৬৫২২৮৪৪"/></a></div>
  <header className="nav" onKeyDown={event=>{if(event.key==='Escape')setOpen(false)}}>
   <div className="w">
    <Link href="/" className="brand"><Logo/><L text="আত্-তাইসির হিফজ মাদ্রাসা"/></Link>
    <div className="nav-actions">
     <LanguageToggle/>
     <ThemeToggle className="icon-btn theme-toggle"/>
     <LocalElement as="button" className="icon-btn menu-toggle" aria-expanded={open} aria-controls="main-nav" aria-label={open?'মেনু বন্ধ করুন':'মেনু খুলুন'} onClick={()=>setOpen(!open)}>{open?'✕':'☰'}</LocalElement>
    </div>
     <LocalElement as="nav" id="main-nav" className={'nav-links '+(open?'is-open':'')} aria-label="প্রধান নেভিগেশন">
     {navigation.map(item=><Link key={item.path} href={item.path} aria-current={pathname===item.path?'page':undefined} className={'l'+(pathname===item.path?' on':'')}><L text={item.label}/></Link>)}
     {sessionStatus==='authenticated'&&<>
      <Link className="btn o" href="/dashboard"><B bn="ড্যাশবোর্ড" en="Dashboard"/></Link>
      <Logout/>
     </>}
     {sessionStatus==='anonymous'&&<>
      <Link className="btn o" href="/login"><L text="লগইন"/></Link>
      <Link className="btn p" href="/register"><B bn="নিবন্ধন" en="Registration"/></Link>
     </>}
     {sessionStatus==='unavailable'&&<span role="status"><B bn="সেশন যাচাই করা যাচ্ছে না" en="Unable to verify session"/></span>}
    </LocalElement>
   </div>
  </header>
 </>;
}
