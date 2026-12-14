import test from 'node:test';
import assert from 'node:assert/strict';
import {isSupportedLocale,normalizeLocale} from '../src/lib/locale-preference.mjs';

test('locale preference accepts only the supported languages',()=>{
 assert.equal(isSupportedLocale('bn'),true);
 assert.equal(isSupportedLocale('en'),true);
 assert.equal(isSupportedLocale('fr'),false);
 assert.equal(isSupportedLocale(undefined),false);
 assert.equal(normalizeLocale('en'),'en');
 assert.equal(normalizeLocale('bn'),'bn');
 assert.equal(normalizeLocale('invalid'),'bn');
});
