// Run locally in an interactive terminal: node --env-file=.env.local scripts/set-owner-password.mjs
import {emitKeypressEvents} from 'node:readline';
import {initializeApp,cert,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {normalizeEmail} from '../src/lib/policy.mjs';

function readHidden(prompt) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error('Run this command in an interactive terminal.');
  }
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    const wasRaw = input.isRaw;
    let value = '';
    emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    process.stdout.write(prompt);
    const cleanup = () => {
      input.removeListener('keypress', onKeypress);
      input.setRawMode(wasRaw);
      input.pause();
      process.stdout.write('\n');
    };
    const onKeypress = (character, key = {}) => {
      if (key.ctrl && key.name === 'c') {
        cleanup();
        reject(new Error('Password setup cancelled.'));
      } else if (key.name === 'return' || key.name === 'enter') {
        cleanup();
        resolve(value);
      } else if (key.name === 'backspace') {
        value = value.slice(0, -1);
      } else if (character && !key.ctrl && !key.meta && value.length < 256) {
        value += character;
      }
    };
    input.on('keypress', onKeypress);
  });
}

async function main() {
  const {FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, SUPER_ADMIN_EMAIL} = process.env;
  if (!FIREBASE_PROJECT_ID || !FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY || !SUPER_ADMIN_EMAIL) {
    throw new Error('Required local Firebase configuration is missing.');
  }
  const app = initializeApp({
    credential: cert({
      projectId: FIREBASE_PROJECT_ID,
      clientEmail: FIREBASE_CLIENT_EMAIL,
      privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    }),
  });
  try {
    const auth = getAuth(app);
    const user = await auth.getUserByEmail(SUPER_ADMIN_EMAIL);
    if (normalizeEmail(user.email) !== normalizeEmail(SUPER_ADMIN_EMAIL) ||
        !user.emailVerified || user.disabled ||
        !user.providerData.some(provider => provider.providerId === 'google.com')) {
      throw new Error('Configured owner must be an existing, verified, enabled Google account.');
    }
    const uid = user.uid;
    const stableJson = value => JSON.stringify(value, (key, item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
      return Object.fromEntries(Object.keys(item).sort().map(name => [name, item[name]]));
    });
    const originalClaims = stableJson(user.customClaims || {});
    const password = await readHidden('New Super Admin password (input hidden): ');
    if (password.length < 12) throw new Error('Use a password of at least 12 characters.');
    const confirmation = await readHidden('Confirm password (input hidden): ');
    if (password !== confirmation) throw new Error('Passwords do not match.');

    await auth.updateUser(uid, {password});
    const updated = await auth.getUser(uid);
    if (updated.uid !== uid || stableJson(updated.customClaims || {}) !== originalClaims ||
        normalizeEmail(updated.email) !== normalizeEmail(SUPER_ADMIN_EMAIL)) {
      throw new Error('Post-update identity or custom-claims check failed.');
    }
    console.log('Password updated for the existing verified owner. UID and custom claims are unchanged.');
  } finally {
    await deleteApp(app);
  }
}

main().catch(() => {
  console.error('Password setup failed. Verify the local Firebase configuration and account status.');
  process.exitCode = 1;
});
