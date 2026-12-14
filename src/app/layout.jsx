import '@/styles/global.css';import '@/styles/auth.css';import {LocaleProvider} from '@/components/Locale';import {cookies} from 'next/headers';import Script from 'next/script';import {isSupportedLocale,LOCALE_COOKIE,normalizeLocale} from '@/lib/locale-preference.mjs';
export const metadata={title:'আত্-তাইসির হিফজ মাদ্রাসা',description:'আত্-তাইসির হিফজ মাদ্রাসা, আশুলিয়া, ঢাকা'};
export default async function Layout({children}){
 const cookieStore=await cookies(),savedLanguage=cookieStore.get(LOCALE_COOKIE)?.value;
 const hasLocaleCookie=isSupportedLocale(savedLanguage);
 const initialLanguage=normalizeLocale(savedLanguage);
 return <html lang={initialLanguage} suppressHydrationWarning><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Naskh+Arabic:wght@500;700&display=swap"/></head><body><Script id="theme-bootstrap" strategy="beforeInteractive" dangerouslySetInnerHTML={{__html:"(function(){var t;try{t=localStorage.getItem('theme')}catch(e){}if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t})()"}}/><LocaleProvider initialLanguage={initialLanguage} hasLocaleCookie={hasLocaleCookie}>{children}</LocaleProvider></body></html>
}
