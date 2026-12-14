'use client';
import {createContext,useContext,useState,useEffect,createElement} from 'react';import {translate} from '@/lib/i18n.mjs';
import {isSupportedLocale,LOCALE_COOKIE,normalizeLocale} from '@/lib/locale-preference.mjs';
const LocaleContext=createContext({lang:'bn',toggle:()=>{}});
function saveLanguage(language){const secure=window.location.protocol==='https:'?'; Secure':'';document.cookie=`${LOCALE_COOKIE}=${language}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;try{localStorage.setItem(LOCALE_COOKIE,language)}catch{}}
export function LocaleProvider({children,initialLanguage='bn',hasLocaleCookie=false}){
 const initial=normalizeLocale(initialLanguage), [lang,setLang]=useState(initial);
 useEffect(()=>{let saved;try{saved=localStorage.getItem(LOCALE_COOKIE)}catch{return}
  if(hasLocaleCookie){if(saved!==initial){try{localStorage.setItem(LOCALE_COOKIE,initial)}catch{}}return}
  if(isSupportedLocale(saved)){setLang(saved);saveLanguage(saved)}
 },[hasLocaleCookie,initial]);
 useEffect(()=>{document.documentElement.lang=lang},[lang]);
 const toggle=()=>{const next=lang==='bn'?'en':'bn';setLang(next);saveLanguage(next)};
 return <LocaleContext.Provider value={{lang,toggle}}>{children}</LocaleContext.Provider>
}
export function useLocale(){const {lang,toggle}=useContext(LocaleContext);return {lang,toggle,t:text=>translate(text,lang),pick:(bn,en)=>lang==='en'?en:bn};}
export function LanguageToggle(){const {lang,toggle}=useLocale();return <button type="button" className="locale-toggle" onClick={toggle} aria-label={lang==='bn'?'Switch to English':'বাংলায় পরিবর্তন করুন'}>{lang==='bn'?'English':'বাংলা'}</button>}
export function L({text}){const {t}=useLocale();return t(text)}
export function B({bn,en}){const {pick}=useLocale();return pick(bn,en)}
export function LocalElement({as,children,...props}){const {t}=useLocale();for(const key of ['placeholder','aria-label','title','alt'])if(typeof props[key]==='string')props[key]=t(props[key]);return createElement(as,props,children)}
export function LocalDate({value}){const {lang}=useLocale();return value?<time dateTime={value}>{new Intl.DateTimeFormat(lang==='en'?'en-GB':'bn-BD',{dateStyle:'medium',timeZone:'Asia/Dhaka'}).format(new Date(value))}</time>:'—'}
