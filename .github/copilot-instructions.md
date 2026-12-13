# Git and GitHub workflow

- After each completed feature, bug fix, or maintenance task, review the changed files and run the relevant tests and build checks before committing.
- Stage only the intended, reviewed files. Confirm `.env.local`, private keys, Firebase service-account JSON, database backups, and sensitive student data are excluded before every commit.
- Never print, log, commit, or push credentials or sensitive student data. Keep real credentials in local-only environment files; preserve public Firebase and Supabase client configuration where appropriate.
- Use a concise Conventional Commit message (`feat:`, `fix:`, `refactor:`, `style:`, `perf:`, `security:`, or `docs:`).
- Push completed commits to `origin/main` automatically when tests pass and GitHub authentication and repository state allow it.
- Never force-push, rewrite remote history, or overwrite existing work. Stop and report conflicts or missing GitHub permissions rather than bypassing them.
- Do not push when relevant tests or production builds fail.
- Follow existing repository instructions, including `AGENTS.md`, and consult the installed Next.js documentation before changing Next.js APIs.
