'use client';
import {createContext,useContext,useState,useEffect,createElement} from 'react';import {translate} from '@/lib/i18n.mjs';
const LocaleContext=createContext({lang:'bn',toggle:()=>{}});
export function LocaleProvider({children}){const [lang,setLang]=useState('bn');useEffect(()=>{try{const saved=localStorage.getItem('madrasa-language');if(saved==='en'||saved==='bn')setLang(saved)}catch{}},[]);useEffect(()=>{document.documentElement.lang=lang},[lang]);const toggle=()=>{const next=lang==='bn'?'en':'bn';setLang(next);try{localStorage.setItem('madrasa-language',next)}catch{}};return <LocaleContext.Provider value={{lang,toggle}}>{children}</LocaleContext.Provider>}
export function useLocale(){const {lang,toggle}=useContext(LocaleContext);return {lang,toggle,t:text=>translate(text,lang),pick:(bn,en)=>lang==='en'?en:bn};}
export function LanguageToggle(){const {lang,toggle}=useLocale();return <button type="button" className="locale-toggle" onClick={toggle} aria-label={lang==='bn'?'Switch to English':'বাংলায় পরিবর্তন করুন'}>{lang==='bn'?'English':'বাংলা'}</button>}
export function L({text}){const {t}=useLocale();return t(text)}
export function B({bn,en}){const {pick}=useLocale();return pick(bn,en)}
export function LocalElement({as,children,...props}){const {t}=useLocale();for(const key of ['placeholder','aria-label','title','alt'])if(typeof props[key]==='string')props[key]=t(props[key]);return createElement(as,props,children)}
export function LocalDate({value}){const {lang}=useLocale();return value?<time dateTime={value}>{new Intl.DateTimeFormat(lang==='en'?'en-GB':'bn-BD',{dateStyle:'medium',timeZone:'Asia/Dhaka'}).format(new Date(value))}</time>:'—'}
