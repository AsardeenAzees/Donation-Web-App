# Release evidence and coverage

Local verification used Windows, Node 22.17.0 and PostgreSQL 17.12. Use Node 24 LTS for new installations to satisfy all tooling engine ranges. ESLint, strict TypeScript, 5 component and unit tests, 12 pgTAP checks, the transactional integration suite, the restoration drill, Deno checking and the configured production build passed. npm audit reported zero known vulnerabilities in the lockfile at review.

Playwright passed 15/15 in the first complete cross-browser run. After final edits 14 passed together. The remaining Firefox handover timed out during a 19-hour host clock interruption and passed on an isolated rerun with the original timeout and assertions. The subsequent Edge check and build both exited successfully. The combined check command recorded that timeout, so the final evidence includes the separate rerun.

## What was exercised

| Requirement | Evidence | Scope |
| --- | --- | --- |
| Anonymous access and RLS | tests/policy.sql and tests/database.mjs | 12 pgTAP assertions plus direct role denial, private schema, protected functions and location counts |
| Staff and member access | tests/database.mjs | AAL1 denial, appointment restrictions, self-review prevention, role injection, isolation, restricted evidence and privacy cases |
| Verification and approvals | database.mjs and app.spec.ts | Draft, evidence, review assignment, independent approval, expiry, rejection of invalid transitions, withdrawal and reapproval of revisions |
| Contribution accounting | database.mjs | Two SQL connections competing for capacity, same-key retry, changed payload, unit weighting, delivery, disputes, confirmation and completion |
| Member and staff UI | tests/app.spec.ts | Five scenarios in Chromium, Firefox and WebKit. Login adapter, redirects, search, saves, evidence, private notes, review, multi-user handover and network recovery |
| Accessibility and responsive | tests/app.spec.ts | Home axe WCAG A/AA tags and document widths at 320, 390, 768 and 1280. Additional desktop and mobile visual review |
| Forms, localization and status logic | tests/components.test.tsx | Five Vitest/Testing Library tests covering boundary quantities, paging, state-dependent actions, errors and language switch |
| Incident controls | tests/database.mjs | Pausing offers, suspending and reactivating accounts and organizations, hiding suspended needs, money disabled |
| Private samples | tests/database.mjs | Owner read, cross-account isolation and anonymous denial for fictional examples |
| Recovery | tests/database.mjs | Export and restore 25 tables into a second empty disposable PostgreSQL cluster, compare rows, reset sequences and compare public projection |
| Deployment | .github/workflows/quality.yml and scripts/smoke.mjs | Local build with CI-only public parameters, separate operator-gated deployment and read-only post-release checks |

A separate Chrome check at 320 and 768 CSS pixels found no document overflow on discovery, organizations, staff verification, moderation, administration, settings, the application dialog, notifications or help. Additional axe checks reported no violations in the selected tags on discovery, administration and settings.

## Mobile lab

Lighthouse 12.8.2, headless local Chrome, default simulated mobile settings. The production Vite bundle ran on loopback. Browser interception forwarded anonymous browse calls to the local PostgreSQL adapter. The rendered homepage contained three cards with generic artwork in production mode. No production network, remote Auth or Storage was tested. A development-server diagnostic scored 30/100 on performance with a cold dependency optimizer. The initial production bundle scored 80. Follow-up runs with different loading strategies ranged from 81 to 85.

The prerendered build measured **81 performance, 100 accessibility, FCP 2.4 s, LCP 3.2 s, CLS 0 and TBT 370 ms**. This misses the performance and LCP goals. INP needs real interactions and field measurements. TBT does not establish INP. Profile main-thread work, consider deferring nonessential UI code, and retest on hosted mobile networks. A single automated accessibility score cannot establish WCAG compliance.

## Outstanding gates

- Exercise the actual Supabase Data API, Google consent and cancellation, JWT refresh/revocation, TOTP, email recovery when enabled, storage denial and signed URL expiry, Turnstile, edge CPU limits and quota exhaustion in a segregated staging environment. Auth claims and storage are adapters in the local tests. No production data, cloud credentials, provider deployment or provider backup was used.
- Conduct an independent threat and privacy assessment. JPEG decoding and re-encoding strip metadata. There is no antivirus or malware scanning. Short-lived signed URLs can be reused until expiry. Read operations rely on provider limits. Account-level throttling covers successful writes. Anti-fraud review still requires trained operators. Review incident handling, staff recovery, duplicate institutions, image retention and legal holds.
- Complete Sinhala and Tamil translation beyond the principal navigation and discovery strings, including legal notices, form strings and notifications. All translations need native review. Validate full keyboard flow, screen readers, zoom, device-specific layouts and target hardware. No broad accessibility certification.
- Organization onboarding currently verifies a representative per application. Duplicate institutions and representative changes require operator reconciliation. Listing filters use bounded pages, and requester selectors show the first eligible results. Appeals are investigated as cases. Decisions requiring reversal use a new review or application. No automatic external institutional lookup or payment confirmation.
- Hosted backup, identity recovery, object restore, Cloudflare security headers, GitHub-hosted Actions and deployment smoke checks require a real staging project. Public operation remains closed pending written operator approval. Do not use the local authentication simulator with real users.
