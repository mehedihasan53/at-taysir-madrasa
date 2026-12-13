export const roles = ['super_admin', 'admin', 'teacher'];
export const requestedRoles = ['admin', 'teacher'];
export const normalizeEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
export function isOwnerIdentity(identity, owner) {
  return Boolean(normalizeEmail(owner) && identity?.email_verified === true && normalizeEmail(identity.email) === normalizeEmail(owner) && ['google.com', 'password'].includes(identity.firebase?.sign_in_provider));
}
export function isActiveIdentity(identity, user, owner) {
  return Boolean(identity?.email_verified === true && user?.status === 'active' && user.firebase_uid === identity.uid && roles.includes(identity.role) && user.role === identity.role && normalizeEmail(user.email) && normalizeEmail(user.email) === normalizeEmail(identity.email) && (identity.role !== 'super_admin' || isOwnerIdentity(identity, owner)));
}
export function recentLogin(identity, now = Date.now()/1000) {
  return Number.isFinite(identity?.auth_time) && identity.auth_time <= now + 30 && now - identity.auth_time <= 300;
}
export function validRegistration({name, role, token} = {}) {
  return requestedRoles.includes(role) && typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 120 && typeof token === 'string' && token.length > 0 && token.length <= 16384;
}
export function originAllowed(origin, requestUrl, configured) {
  try { return Boolean(origin && origin === new URL(configured || requestUrl).origin); } catch { return false; }
}
export const validUid = value => typeof value === 'string' && value.length > 0 && value.length <= 128 && !/[\x00-\x1f\x7f]/.test(value);
export const validAccountAction = (uid,action,actor) => validUid(uid) && uid!==actor && ['reject','deactivate'].includes(action);
