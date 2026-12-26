# Karuna

A configurable, independent Sri Lankan community support platform. Search reviewed requests, verify requesters, coordinate goods, services and volunteer time, and follow confirmed deliveries. The local catalogue, identities and imagery are fictional.

## Run the local application

Use Node 24 LTS and npm. From the repository root run

```sh
npm ci
npm run dev
```

Open [127.0.0.1:5173](http://127.0.0.1:5173). Startup initializes a fresh PostgreSQL 17 database on loopback with a random credential. Windows, macOS and Linux require native optional npm dependencies. Run under a regular user. Stop with Ctrl+C. Allow a short delay on first start. No provider account, domain or Docker service is needed. Restarting resets all fictional data. Never enter real personal information into this demo.

1. Choose Sign in → Member in one browser tab and Requester in another. Each tab has an independent simulated session. Use Moderator in a third tab.
2. As Requester, use My requests → Create request. Save an item, upload a small JPEG if desired and send for review.
3. In Review needs, inspect evidence, record a reason and publish. Refresh Explore needs as Member and offer help.
4. In Incoming, accept. Mark delivered in the member’s Contributions, then confirm receipt as requester. At 100% attach completion evidence, then ask the moderator to complete the request.
5. To test verification from scratch choose Verification → Start verification. Use Verify applicants to claim the application and decide. Super administrator can pause operations and manage permissions. Refresh other sessions to see changes immediately.

## Architecture and release

- React, strict TypeScript, Vite, Tailwind, Radix Dialog, Lucide, Router, Query, i18next and Supabase. The production homepage is statically rendered without personal data. Database functions enforce access and state transitions. Hosted writes use an authenticated Deno Edge Function. The local adapter runs the same database rules.
- [Architecture, ER diagram and API contracts](docs/architecture.md) · [Operator setup, backup and incident response](docs/operations.md) · [Test evidence and limitations](docs/validation.md) · [Artwork](docs/artwork.md).
- Stop the demo before browser tests. Install Playwright browsers with `npx playwright install chromium firefox webkit`. Run `npm test`, `npm run test:db` and `npm run test:e2e`. The SQL suite fetches a pinned pgTAP release through curl and verifies its checksum. Windows requires tar, Linux requires unzip. Tests start their own isolated databases. `npm run types` regenerates the public API types.
- For hosted builds copy .env.example to .env.local with real **public** settings. `npm run check` runs lint, type checking, component, database and browser tests, Edge checking and production build. CI uses nonfunctional build-time identifiers for verification. `npm run build` intentionally fails without configuration. Never deploy a CI verification build. Only publish a configured dist directory after operator authorization.
- Public launch, monetary contributions and email login default off. The app never handles funds. Brand and public contact are configurable. Local sign-in is separate from the hosted authentication path. English is the fallback. Sinhala and Tamil require further translation and native review.

**Release status** — production-oriented portfolio demonstration. Hosted integration, privacy and institutional approvals, operational controls and a supervised pilot remain prerequisites for public operation.
