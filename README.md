# Karuna · Community support in Sri Lanka

**[Live site](https://donation-web-app.azeesasardeen.workers.dev/) · [Product walkthrough](#how-a-request-works) · [Architecture & ER diagram](docs/architecture.md) · [Test results](docs/validation.md)**

I built Karuna so people in Sri Lanka can find reviewed requests for goods, professional services and volunteer time. The platform tracks each item from the first offer to confirmed delivery.

**[Asardeen Azees](https://github.com/AsardeenAzees)** · Full-stack engineering, QA automation and DevOps<br>
[Portfolio](https://azeesasardeen.github.io/asardeen-portfolio/) · [LinkedIn](https://www.linkedin.com/in/asardeen-azees/) · [Email me](mailto:azeesasardeen@gmail.com)

[![Karuna homepage with district search, contribution categories and an illustration of two volunteers sharing supplies](docs/screenshots/karuna-home.jpg)](https://donation-web-app.azeesasardeen.workers.dev/)

**Portfolio demo.** The hosted site is available for preview. Public posting and monetary contributions are disabled. The [local demo](#run-it-locally) lets you try all roles with fictional data and no cloud credentials.

## How a request works

Suppose a school needs desks. A moderator first checks that the representative can act for the school. A second review covers the request itself, including quantities, deadlines and handover arrangements. Staff cannot approve their own submissions.

| Moderator review | Donor offer |
| --- | --- |
| [![Moderator checking the beneficiary, targets and delivery arrangements before publishing a fictional request](docs/screenshots/request-review.jpg)](docs/screenshots/request-review.jpg) | [![Donor offering five desk and chair sets, proposing a handover and choosing public anonymity](docs/screenshots/donor-offer.jpg)](docs/screenshots/donor-offer.jpg) |
| The reviewer records a decision. Material edits require another review. | The donor offers a quantity and can keep their name private. |

Accepting an offer reserves the items. The donor marks them delivered and the requester confirms receipt. **Only confirmed quantities count toward the goal.** An independent moderator can resolve a dispute.

## Engineering decisions

### What if two donors each offer seven desks and the school needs ten?

Both pledges are valid. In a [database integration test](tests/database.mjs#L210-L234), I use two connections to try to accept both at once.

The [PostgreSQL transaction](supabase/migrations/202612250003_commands.sql#L2-L46) locks the request and checks capacity again. **One acceptance succeeds, the other returns `CAPACITY`, and three desks remain available.** The same test checks that retrying a pledge returns the original result and that changing the quantity while reusing the same key fails.

### Code tour

| Area | Implementation | Evidence |
| --- | --- | --- |
| Frontend & UX | React, strict TypeScript, Vite and Tailwind CSS power search across 25 districts. i18next supports English and partial Sinhala and Tamil translations. | [Discovery UI](src/Discovery.tsx) · [Translations](src/i18n.ts) |
| Backend & security | Supabase Auth, staff MFA and PostgreSQL row-level security protect private data. A Deno function re-encodes JPEGs and issues 45-second links after checking access. | [Edge Function](supabase/functions/exchange/index.ts) · [Access tests](tests/policy.sql) |
| QA automation | Playwright covers three browser engines, role isolation and network recovery. The suite includes axe accessibility checks, 320 px layout tests and Vitest component tests. | [Browser tests](tests/app.spec.ts) · [Component tests](tests/components.test.tsx) |
| DevOps & recovery | GitHub Actions runs verification. Cloudflare Workers independently builds pushes to `main`. A restore drill compares 25 tables across two disposable PostgreSQL databases. | [CI](.github/workflows/quality.yml) · [Restore drill](tests/database.mjs#L6-L78) · [Smoke checks](scripts/smoke.mjs) |

[![GitHub Actions verification on main](https://github.com/AsardeenAzees/Donation-Web-App/actions/workflows/quality.yml/badge.svg?branch=main)](https://github.com/AsardeenAzees/Donation-Web-App/actions/workflows/quality.yml)

## Run it locally

Use **Node.js 24** and npm as a regular user. From the repository root, run

```sh
npm ci
npm run dev
```

Open [127.0.0.1:5173](http://127.0.0.1:5173). The demo starts a disposable PostgreSQL 17 database and runs the same migrations as the hosted app. It simulates sign-in and stores uploaded images in memory. Keep native optional npm dependencies enabled. Restarting resets the demo.

<details>
<summary><strong>Try a handover in three browser tabs</strong></summary>

Use **Sign in** in each tab to pick a different demo role. Refresh between steps to see the other roles’ changes. Use fictional information only.

1. **Requester** → **My requests** → **Create request**. Add an item, save the draft and select **Send for review**.
2. **Moderator** → **Review needs**. Check the details, record a reason and publish.
3. **Member** → **Explore needs**. Open the request and select **Offer help**.
4. **Requester** → **Incoming**. Accept the pledge. In the member tab, open **Contributions** and mark the delivery. Return to the requester tab to confirm receipt.
5. For a fully supplied request, attach completion evidence and have the moderator review it.

To try the earlier verification step, start as a member under **Verification**. A moderator can claim the application under **Verify applicants**.

</details>

<details>
<summary><strong>Run tests and prepare a hosted build</strong></summary>

Stop the demo before running Playwright. The database and browser suites start isolated test environments. The database suite downloads a checksum-verified pgTAP release and needs curl plus tar on Windows or unzip on Linux.

```sh
npm test
npm run test:db
npx playwright install chromium firefox webkit
npm run test:e2e
```

For the full gate, copy [.env.example](.env.example) to `.env.local` and configure the **public** build settings. Run `npm run check` for linting, strict type checks, tests, Edge Function checks and a production build. Use `npm run types` to regenerate the database API types after schema changes.

Follow the [deployment and operations guide](docs/operations.md) for Supabase migrations, Edge Function secrets, Cloudflare builds, backups and rollback. Keep service credentials out of the frontend. Never deploy a CI verification build or load local fixtures into a hosted database.

</details>

## About the developer

I’m Asardeen Azees, a BSc (Hons) graduate specializing in Information Technology. I enjoy working across the stack, from designing the screens people use to testing what happens when two requests reach the database at once. If your team is hiring for **software engineering, QA automation or DevOps**, [get in touch](mailto:azeesasardeen@gmail.com).

Karuna is an independent portfolio project. The examples and [artwork](docs/artwork.md) are fictional. The platform does not handle funds. A supervised pilot, privacy review and institutional approvals remain [open requirements](docs/validation.md).
