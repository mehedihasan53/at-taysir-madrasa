"use client";
import {useLocale} from './Locale';
export default function StudentSearch({value,onChange,count}){
 const {pick}=useLocale();
 return <label style={{display:'grid',gap:4,marginBlock:10}}>
 {pick('নাম বা শিক্ষার্থী আইডি','Name or student ID')}
 <input type="search" maxLength={100} value={value} placeholder="1, 01, ০০০১, ST-0001" onChange={e=>onChange(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}} style={{font:'inherit',minWidth:0,width:'100%',padding:'9px 12px',color:'var(--t)',background:'var(--s)',border:'1px solid var(--m)',borderRadius:10}}/>
 {value.trim()&&<small role="status">{pick('মিলেছে','Matches')} · {count}</small>}
 </label>
}