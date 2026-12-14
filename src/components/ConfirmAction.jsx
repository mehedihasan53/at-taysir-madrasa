'use client';
import {useRef} from 'react';
import {B} from './Locale';

export default function ConfirmAction({label,description,onConfirm,busy,className}){
 const dialog=useRef(null);
 return <>
  <button type="button" className={className} disabled={busy} onClick={()=>dialog.current.showModal()}>{label}</button>
  <dialog className="ui-confirm" ref={dialog} aria-label={description}>
   <h2>{label}</h2>
   <p>{description}</p>
   <form method="dialog">
    <button className="btn o" autoFocus><B bn="বাতিল" en="Cancel"/></button>
    <button type="button" className="btn p" disabled={busy} onClick={()=>{dialog.current.close();onConfirm()}}>{label}</button>
   </form>
  </dialog>
 </>;
}
