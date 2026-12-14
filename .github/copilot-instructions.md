# Git and GitHub workflow

- After each completed feature, bug fix, or maintenance task, review the changed files and run the relevant tests and build checks before committing.
- Stage only the intended, reviewed files. Confirm `.env.local`, private keys, Firebase service-account JSON, database backups, and sensitive student data are excluded before every commit.
- Never print, log, commit, or push credentials or sensitive student data. Keep real credentials in local-only environment files; preserve public Firebase and Supabase client configuration where appropriate.
- Use a concise Conventional Commit message (`feat:`, `fix:`, `refactor:`, `style:`, `perf:`, `security:`, or `docs:`).
- Push completed commits to `origin/main` automatically when tests pass and GitHub authentication and repository state allow it.
- Never force-push, rewrite remote history, or overwrite existing work. Stop and report conflicts or missing GitHub permissions rather than bypassing them.
- Do not push when relevant tests or production builds fail.
- Follow existing repository instructions, including `AGENTS.md`, and consult the installed Next.js documentation before changing Next.js APIs.

## Ongoing development workflow

- Complete routine implementation, debugging, browser checks, tests, and builds independently; ask for help only when credentials, platform permissions, destructive data changes, or critical security decisions block progress.
- For authentication UI changes, preserve Firebase and server-session security, database permissions, existing roles, and the At-Taysir Islamic visual identity.
- Keep authentication pages centered and single-column with a shared, subtle Islamic-pattern backdrop; avoid split-screen panels and decorative clutter.
- Verify authentication screens in light and dark themes at mobile, tablet, and desktop sizes; confirm desktop viewport fit and mobile scrolling before considering responsive work complete.
- Communicate progress and results in Bengali. Do not claim real account flows work unless they were exercised with authorized test credentials.
- After reviewing changes and passing relevant tests/builds, stage only intended safe files, create a Conventional Commit, and push to `origin/main` when the repository permits. Never stage secrets, force-push, or deploy to production without explicit approval.
