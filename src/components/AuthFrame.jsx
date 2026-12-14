'use client';

import {useState} from 'react';
import Link from 'next/link';
import {B, L, LanguageToggle, useLocale} from '@/components/Locale';
import Logo from '@/components/Logo';
import ThemeToggle from '@/components/ThemeToggle';

export function AuthIcon({name}) {
  const paths = {
    user: <><circle cx="12" cy="8" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></>,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></>,
    eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></>,
    eyeOff: <><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a14 14 0 0 1-3.2 4.1M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7a10 10 0 0 0 3-.5"/></>,
    arrow: <><path d="M19 12H5m7 7-7-7 7-7"/></>,
  };
  return <svg className="auth-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export function AuthField({id, label, icon, type='text', ...inputProps}) {
  const [visible, setVisible] = useState(false);
  const {pick} = useLocale();
  const password = type === 'password';
  const {placeholder, placeholderEn, ...fieldProps} = inputProps;

  return <div className="auth-field">
    <label htmlFor={id}><L text={label}/></label>
    <span className="auth-input-wrap">
      <AuthIcon name={icon}/>
      <input id={id} type={password && visible ? 'text' : type} placeholder={placeholder ? pick(placeholder, placeholderEn || placeholder) : undefined} {...fieldProps}/>
      {password && <button className="auth-password-toggle" type="button" aria-label={visible ? pick('পাসওয়ার্ড লুকান','Hide password') : pick('পাসওয়ার্ড দেখান','Show password')} aria-pressed={visible} onClick={() => setVisible(!visible)}>
        <AuthIcon name={visible ? 'eyeOff' : 'eye'}/>
      </button>}
    </span>
  </div>;
}

export function GoogleMark() {
  return <svg className="auth-google-mark" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.3l7.8 6.1C12.2 13.8 17.5 9.5 24 9.5Z"/>
    <path fill="#4285F4" d="M46.1 24.5c0-1.6-.2-3.2-.5-4.7H24v9h12.4c-.6 2.9-2.2 5.3-4.7 6.9l7.3 5.7c4.3-4 7.1-9.9 7.1-16.9Z"/>
    <path fill="#FBBC05" d="M10.4 28.6a14.5 14.5 0 0 1 0-9.2l-7.8-6.1a24 24 0 0 0 0 21.4l7.8-6.1Z"/>
    <path fill="#34A853" d="M24 48c6.5 0 12-2.1 16-5.8l-7.3-5.7c-2 1.3-4.7 2.1-8.7 2.1-6.5 0-11.8-4.3-13.6-10.2l-7.8 6.1C6.5 42.6 14.6 48 24 48Z"/>
  </svg>;
}

export default function AuthFrame({mode, children}) {
  const isRegister = mode === 'register';
  const isReset = mode === 'reset';
  const {pick} = useLocale();

  return <main className="auth-page">
    <section className="auth-brand-panel" aria-label={pick('আত্-তাইসির হিফজ মাদ্রাসা','At-Taysir Hifz Madrasa')}>
      <div className="auth-brand-top">
        <Link href="/" className="auth-brand-link">
          <Logo/>
          <span><strong><L text="আত্-তাইসির হিফজ মাদ্রাসা"/></strong><small><B bn="আশুলিয়া, ঢাকা" en="Ashulia, Dhaka"/></small></span>
        </Link>
      </div>
      <div className="auth-brand-copy">
        <span className="auth-eyebrow"><span aria-hidden="true"/> <B bn="জ্ঞান · আদব · আমল" en="Knowledge · Character · Practice"/></span>
        <h1><B bn="ইলমের আলোয় গড়ি আগামীর পথ" en="A brighter path through knowledge"/></h1>
        <p><B bn="আত্-তাইসির হিফজ মাদ্রাসার নিরাপদ ব্যবস্থাপনা পোর্টালে স্বাগতম।" en="Welcome to the secure management portal of At-Taysir Hifz Madrasa."/></p>
        <div className="auth-brand-note"><span className="auth-note-mark" aria-hidden="true">✦</span><span><B bn="বিশ্বাস, যত্ন ও শিক্ষার একসাথে পথচলা" en="Learning together with trust and care"/></span></div>
      </div>
      <div className="auth-arch-stage" aria-hidden="true"><div className="auth-arch-outline"/><div className="auth-arch-inner"><Logo/><span>التيسير حفظ مدرسة</span></div></div>
      <div className="auth-brand-footer"><span>© <L text="আত্-তাইসির হিফজ মাদ্রাসা"/></span><span><B bn="নুরানী · নাজেরা · হিফজ" en="Noorani · Nazera · Hifz"/></span></div>
    </section>

    <section className="auth-form-panel">
      <div className="auth-toolbar">
        <Link className="auth-home-link" href="/"><AuthIcon name="arrow"/><span><B bn="ওয়েবসাইট" en="Website"/></span></Link>
        <div className="auth-toolbar-actions"><LanguageToggle/><ThemeToggle className="auth-theme-toggle"/></div>
      </div>
      <div className="auth-content">
        <div className="auth-card-heading">
          <span className="auth-card-kicker"><B bn={isRegister ? 'নতুন অ্যাকাউন্ট' : isReset ? 'পাসওয়ার্ড পুনরুদ্ধার' : 'আপনার অ্যাকাউন্ট'} en={isRegister ? 'NEW ACCOUNT' : isReset ? 'PASSWORD RECOVERY' : 'YOUR ACCOUNT'}/></span>
          <h2><B bn={isRegister ? 'রেজিস্ট্রেশন' : isReset ? 'পাসওয়ার্ড রিসেট' : 'লগইন'} en={isRegister ? 'Registration' : isReset ? 'Reset password' : 'Sign in'}/></h2>
          <p><B bn={isRegister ? 'আবেদন করতে নিচের তথ্যগুলো পূরণ করুন।' : isReset ? 'আপনার অ্যাকাউন্টের ইমেইল লিখুন।' : 'আপনার অ্যাকাউন্টে প্রবেশ করতে তথ্য দিন।'} en={isRegister ? 'Complete the details below to submit your application.' : isReset ? 'Enter the email address for your account.' : 'Enter your details to securely access your account.'}/></p>
        </div>
        {children}
        <p className="auth-secure-note"><span aria-hidden="true">⌑</span><B bn="আপনার তথ্য নিরাপদ সংযোগে সুরক্ষিত থাকে" en="Your information is protected by a secure connection"/></p>
      </div>
      <footer className="auth-form-footer"><L text="আত্-তাইসির হিফজ মাদ্রাসা"/><span aria-hidden="true">·</span><B bn="শিক্ষা ও সেবায় নিয়োজিত" en="Dedicated to learning and service"/></footer>
    </section>
  </main>;
}
