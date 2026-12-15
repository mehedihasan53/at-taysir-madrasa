// Local test and backup configuration helpers. No network calls or credential output.
export function isDisposableDb(env,kind='test') {
 const prefix=kind==='restore'?'madrasa_restore_test':'madrasa_test';
 return ['localhost','127.0.0.1','::1'].includes(env.PGHOST) && !env.PGHOSTADDR && !env.PGSERVICE && !env.PGSERVICEFILE && /^[0-9]{1,5}$/.test(env.PGPORT||'') && Number(env.PGPORT)>0 && Number(env.PGPORT)<=65535 && !!env.PGUSER && new RegExp(`^${prefix}(?:_[a-z0-9]+)?$`).test(env.PGDATABASE||'');
}
export const managedSupabaseOrigin=value=>typeof value==='string' && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(value);
export function releaseHealthPassed(h){return h?.schema_version==='6.2' && h.result_corrections===true && h.database===true && h.private_sessions===true && h.private_students===true && h.private_photos===true && h.private_tables===true && h.private_views===true && h.private_rpcs===true && h.ledger_protected===true && h.class_count===7;}
