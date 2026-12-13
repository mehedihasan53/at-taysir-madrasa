# V6.1 test report

## Executed successfully
- `npm test`: 197 tests, 197 passed, 0 failed (189 existing + 8 new). Sharp 0.34.1 was already installed in the authoring runtime and was temporarily linked for isolated real image tests; full application dependencies were not installed. Tested SHA-256 session fingerprints, matching/expired/revoked session state, genuine JPEG/PNG/WebP decode/re-encode, EXIF removal and orientation, dimensions, invalid header, MIME mismatch and oversized pixel count. These tests do not establish live Firebase or SQL behavior.
- Chromium using `set_content`: 12 responsive CSS fixture combinations (320, 375, 430, 768, 1024, 1440 pixels × light/dark), checked horizontal document overflow, input height and mobile menu fixture toggle. Real project CSS, representative markup, not live React page renders.
- Chromium: original supplied main JS bundle executed inline with original CSS, input sample student name and marks, generated a sheet containing name and A+, and called intercepted print handler. No actual print or PDF download verified. Dynamic asset navigation was blocked by environment policy; no external assets/fonts loaded.
- TypeScript parser: 147 JS/JSX/MJS files, 399 local import/export/dynamic-import paths resolved, zero parse or import-path errors. Not a full TypeScript type check or Next.js build.
- Python browser scripts compile.
- Original result reference files and deployed bundled assets: 26 entries compared against V6.0 ZIP; all unchanged byte-for-byte.
- Private-key and Supabase secret-key pattern scan: no matching secret payload in project files. Public Firebase config is intentionally included. Not an exhaustive security audit.

## Blocked / not executed
- `npm install --no-audit --no-fund --fetch-retries=0`: EAI_AGAIN registry.npmjs.org. `npm run build` and `npm run dev`: next not found. `npm run audit:dependencies`: ENOLOCK. No main lockfile generated, no dependency vulnerability result.
- Chromium network navigation to a local test fixture origin: ERR_BLOCKED_BY_ADMINISTRATOR. Full application browser tests and real PDF downloads deferred. Offline fixture checks above succeeded.
- Supabase SQL migration/rollback tests, Firebase sign-in, live session revocation, database privilege checks, financial transaction and concurrency checks: not run; rotated credentials and database access required. No production calls made. PostgreSQL CLI/server unavailable here.
- Backup/restore round-trip, private Storage backup, performance/load benchmark, full bilingual and accessibility audit, WhatsApp message delivery, Vercel deployment: not verified. Backup/restore tooling and live smoke scripts included; manual staging validation still required.
