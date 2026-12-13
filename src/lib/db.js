import 'server-only';
import {createClient} from '@supabase/supabase-js';
let client;
export function db(){if(!client){const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;if(!url||!key)throw new Error('Supabase configuration missing');client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init={})=>{const timeout=AbortSignal.timeout(15000);const signal=init.signal?AbortSignal.any([init.signal,timeout]):timeout;return fetch(input,{...init,signal,cache:'no-store'});}}})}return client}
export function checked(result){if(result.error)throw new Error('Database operation failed');return result.data}
export async function findUser(uid){return checked(await db().from('users').select('*').eq('firebase_uid',uid).maybeSingle())}
export async function insertUser(row){checked(await db().from('users').upsert(row,{onConflict:'firebase_uid',ignoreDuplicates:true}));return findUser(row.firebase_uid)}
