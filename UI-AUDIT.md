# UI redesign · 14 December 2026

Status denotes implementation, not certification. See UI-5 for test scope.

- UI-1 · UX-01 iframe stylesheet, 02–03 native modal drawer with focus return, 04 earlier navigation collapse, 05 input edges, 09 bilingual titles, 18 input sizing.

- UI-2 · UX-17 route loading, 23 confirmation dialog for accounts and publication (transaction prompts retained), 25 spacing, 29 lock icon, 30 motion. UI-1 tests 224/224 and Node 22 production build passed.

- UI-3 · UX-10 published leadership only, 11 gallery fallback (approved content still needed), 12 call preparation, 15 typography, 16 headings, 19 repetition, 26 footer, 27 controls, 28 chips. UI-2 tests 224/224 and build passed.

- UI-4 · UX-06 finance jump links & collapsed billing, 07 directory cards and scroll tables, 08 six exam stages, 13–14 grouped drawer and compact header, 20 collapsed creation (existing class edits already used details), 22 Hifz progress and next student, 24 contextual guidance. UI-3 tests 224/224 and build passed.

## UI-5 · verification and remaining acceptance gates

| ID | Result |
|---|---|
| UX-01 | Verified at 375×812. Embedded generator height 154 → 585px. |
| UX-02 | Escape closes the drawer and returns focus to the menu. |
| UX-03 | Main offset stayed at 127px with the drawer open and closed. |
| UX-04 | Signed-in English header at 1280px occupied one 72px row. |
| UX-05 | Separate field outlines. Light 3.59:1 and dark 6.31:1 against card surfaces. |
| UX-06 | Jump links, folded billing and cash entry. Finance still needs workflow testing with staff. |
| UX-07 | Student table 301px in 301px. Teacher and canteen cards implemented. Wide ledgers still scroll. |
| UX-08 | Six selectable exam stages checked without saving. |
| UX-09 | Bilingual page titles. All 12 guest titles unique. |
| UX-10 | Partial. Director presented as leadership. Approved teacher profiles unavailable. |
| UX-11 | Partial. Gallery fallback and onward navigation. No approved photographs. |
| UX-12 | Preparation checklist and contact routes. Official documents, dates and fees not supplied. |
| UX-13 | Sidebar grouped with the existing role-specific link set. |
| UX-14 | Condensed profile header on mobile. |
| UX-15 | Shared sizing and spacing. Retained system English fonts and existing Bengali/Arabic families. |
| UX-16 | Corrected public card heading levels. Original standalone app unchanged. |
| UX-17 | Route-aware skeletons for summary, forms and lists. |
| UX-18 | Form field sizing set to 1rem. |
| UX-19 | Removed repeated admission bar and duplicate home section. |
| UX-20 | Collapsed creation forms. Existing class edit form was already collapsible. |
| UX-21 | Local production guest tests on 127.0.0.1 passed with matching APP_ORIGIN. Use localhost:3000 for development. Alternate dev origin not enabled. |
| UX-22 | Daily recorded count and next-student focus. No live save attempted. |
| UX-23 | Partial. Account and result confirmations use dialogs. Native financial, messaging and other guards retained. |
| UX-24 | Added task guidance and shortcuts. |
| UX-25 | Shared shape, spacing and control states. Legacy module styles remain. |
| UX-26 | Footer quick links condensed. |
| UX-27 | Shared controls and disclosure chevrons. |
| UX-28 | Responsive chip spacing adjusted. |
| UX-29 | Replaced ambiguous glyph with lock icon. |
| UX-30 | Shared transition timing and reduced-motion rules. |

Node 22.24.0 build passed in all phases. Local workspace tests 224 passed, including pre-existing uncommitted auth tests excluded from UI commits. ESLint 9 with JSX parsing and no-dupe-keys, no-dupe-args, no-const-assign and no-unreachable passed. No repository lint preset. Temporary TypeScript 5 checkJs on src still reports 85 diagnostics versus 88 on 073f17e, including JSX key typing in Hifz. No clean project-wide type gate.

Run python tests/browser/public-audit.py with CHROMIUM_PATH, MADRASA_TEST_ORIGIN and optional AXE_PATH pointing to local axe.min.js. Local production on 127.0.0.1:3187 passed 12 guest routes × 11 widths × four language/theme combinations. Axe WCAG 2 A/AA and 2.1 AA tagged rules reported no violations in 48 samples (375px home, 1920px other routes). These samples do not certify WCAG compliance. Home responseStart samples 1404, 358, 276 and 235 ms on local machine, not field Web Vitals.

Run python -X utf8 tests/browser/offline-layout.py for 12 fixture combinations, sample result, bundled jsPDF download and Chromium print PDF. No real records. Not a print fidelity check. Authorized Chrome checks used the available Super Admin session on localhost. Dedicated Teacher/Admin sessions, device and screen reader testing, payment and notification submissions, receipt print fidelity and production field metrics remain outstanding.

Heuristic reassessment in original category order: 8.5, 8.0, 8.1, 7.8, 8.0, 7.8, 8.1, 7.6, 7.8, 7.4. Original weights yield 7.94/10. No 9.2 certification.
