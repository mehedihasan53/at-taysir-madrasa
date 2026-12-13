'use client';import {useLocale} from '@/components/Locale';
import {L} from '@/components/Locale';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
export default function AccountAction({uid,action}){const {t:localize}=useLocale();
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');const router=useRouter();
 const label=action==='reject'?'প্রত্যাখ্যান':'নিষ্ক্রিয়';
 async function submit(){if(!window.confirm(localize(label)+' — '+localize('করতে চান?')))return;setBusy(true);setMessage('');try{
 const r=await fetch('/api/account-status',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({uid,action})});const result=await r.json();if(!r.ok)throw Error(result.error||'Request failed');if(result.revocationPending)window.alert(localize('Dashboard access বন্ধ হয়েছে; Firebase token revocation পুনরায় যাচাই করুন।'));router.refresh();
 }catch(e){setMessage(e.message)}finally{setBusy(false)}}
 return <><button type="button" className="btn o" disabled={busy} onClick={submit}><L text={label}/></button>{message&&<p role="alert"><L text={message}/></p>}</>;
}
