# Karuna
Sri Lankan moderated support exchange. React SPA, Supabase Auth/Postgres/Storage, server-only writes. Keep names configurable, English/Sinhala/Tamil resources and 320px layouts. No custody, money off, no public launch without operator review.
- Use strict TS, bounded reads and SQL transactions. Never expose service keys. Keep all domain tables private under RLS. Authorize every operation and require staff AAL2. Preserve events and versions.
- Only run fixtures and destructive checks in disposable local databases. Never seed hosted environments. Use npm ci and npm run check. Document any unexecuted gates.
- Progress: portfolio demonstration implemented. Run npm run dev for ephemeral PostgreSQL 17 and tab-scoped demo accounts. Stop it before running Playwright. Hosted builds require the public environment in .env.example. Use Node 24.
- src contains the SPA. SQL migrations in supabase/migrations are authoritative. scripts/harness.mjs is the isolated test adapter. Regenerate src/database.ts with npm run types. Keep all credentials, fixtures and demo auth paths out of dist.
- Local checks and remaining gates are in docs/validation.md. Next priorities are hosted staging tests for OAuth, MFA, private Storage and Turnstile, privacy review, mobile performance and native translation review. See docs/operations.md before any deployment.
