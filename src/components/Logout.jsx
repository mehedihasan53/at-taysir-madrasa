'use client';
import {L} from '@/components/Locale';
import {useState} from 'react';export default function Logout(){const [error,setError]=useState(false);return <><button className="btn p" onClick={async()=>{try{const r=await fetch('/api/session',{method:'DELETE'});if(!r.ok)throw Error();location.assign('/login')}catch{setError(true)}}}><L text={"লগআউট"}/></button>{error&&<p role="alert"><L text={"লগআউট হয়নি। আবার চেষ্টা করুন।"}/></p>}</>}
