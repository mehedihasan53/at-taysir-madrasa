'use client';

import {useEffect,useState} from 'react';
import {useLocale} from '@/components/Locale';

export default function ThemeToggle({className='theme-toggle'}) {
  const {pick}=useLocale();
  const [theme,setTheme]=useState(null);

  useEffect(()=>{
    const root=document.documentElement;
    const sync=()=>setTheme(root.dataset.theme==='dark'?'dark':'light');
    const observer=new MutationObserver(sync);
    observer.observe(root,{attributes:true,attributeFilter:['data-theme']});
    sync();
    return ()=>observer.disconnect();
  },[]);

  function toggleTheme() {
    const root = document.documentElement;
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    setTheme(next);

    try {
      localStorage.setItem('theme', next);
    } catch {
      // Keep the in-memory selection active when browser storage is unavailable.
    }
  }

  const label=theme==='dark'?pick('লাইট মোডে যান','Switch to light mode'):theme==='light'?pick('ডার্ক মোডে যান','Switch to dark mode'):pick('থিম পরিবর্তন','Change theme');
  return <button type="button" className={className} aria-label={label} title={label} onClick={toggleTheme}>
    <svg className="theme-icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.2 15.6A8.5 8.5 0 0 1 8.4 3.8 8.5 8.5 0 1 0 20.2 15.6Z"/></svg>
    <svg className="theme-icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
  </button>;
}
