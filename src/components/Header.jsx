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
  <a className="public-skip" href="#public-main"><B bn="মূল অংশে যান" en="Skip to content"/></a>
  <header className="nav" onKeyDown={event=>{if(event.key==='Escape'){const group=event.target.closest('details');if(group?.open){group.open=false;group.querySelector('summary').focus()}else if(open){setOpen(false);event.currentTarget.querySelector('.menu-toggle').focus()}}}}>
   <div className="w">
    <Link href="/" className="brand"><Logo/><L text="আত্-তাইসির হিফজ মাদ্রাসা"/></Link>
    <div className="nav-actions">
     <LanguageToggle/>
     <ThemeToggle className="icon-btn theme-toggle"/>
     <LocalElement as="button" className="icon-btn menu-toggle" aria-expanded={open} aria-controls="main-nav" aria-label={open?'মেনু বন্ধ করুন':'মেনু খুলুন'} onClick={()=>setOpen(!open)}>{open?'✕':'☰'}</LocalElement>
    </div>
     <LocalElement as="nav" id="main-nav" className={'nav-links '+(open?'is-open':'')} aria-label="প্রধান নেভিগেশন">
     {[0,[1,4,6],[2,3],5,7,8].map((entry,index)=>{
       const item=id=>{
        const {path,label}=navigation[id];
        return <Link key={path} href={path} aria-current={pathname===path?'page':undefined}
          onClick={e=>{const group=e.currentTarget.closest('details');if(group)group.open=false;setOpen(false)}}
          className={'l'+(pathname===path?' on':'')}><L text={label}/></Link>
       };
       if(!Array.isArray(entry))return item(entry);
       return <details key={index} className="nav-group" name="sections" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}}>
        <summary>{index===1?<B bn="পরিচিতি" en="About"/>:<B bn="শিক্ষা" en="Academics"/>}</summary>
        <div>{entry.map(item)}</div>
       </details>
     })}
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
