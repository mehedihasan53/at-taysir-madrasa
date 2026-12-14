export const LOCALE_COOKIE='madrasa-language';

export function isSupportedLocale(value){
  return value==='bn'||value==='en';
}

export function normalizeLocale(value){
  return value==='en'?'en':'bn';
}
