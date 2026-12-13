import {createHash} from 'node:crypto';
export const sessionFingerprint=cookie=>typeof cookie==='string'&&cookie.length>0&&cookie.length<=16384?createHash('sha256').update(cookie).digest('hex'):null;
export function sessionIsOpen(row,uid,now=Date.now()){
 return Boolean(row&&row.firebase_uid===uid&&row.revoked_at===null&&Number.isFinite(Date.parse(row.expires_at))&&Date.parse(row.expires_at)>now);
}
