# Deploy Karuna from Windows

**Fastest free route** — use [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) for the site and [Supabase Free](https://supabase.com/pricing) for the backend. The CLI can publish the first build from this folder. A GitHub repository, a purchased domain and a running PC are unnecessary once hosted.

**Already have ASP.NET hosting?** Use the same backend and follow **B** in steps 2 and 7 if the provider supports Windows IIS, HTTPS and URL Rewrite. All other steps are shared. The repository contains a React/Vite app and a Supabase Edge Function. There is no ASP.NET project to publish with Visual Studio. A requirement to run the backend itself in ASP.NET Core would be a separate port. A SQL Server database bundled with a Windows account cannot run this schema as-is.

[Setup](#1-prepare-the-project) · [Database](#3-create-the-hosted-database) · [Login](#4-configure-google-sign-in-and-staff-mfa) · [Keys](#5-set-up-turnstile-and-the-backend) · [Upload](#7-upload-one-frontend) · [Verification](#8-verify-the-deployment) · [Administrator](#9-create-the-first-administrator) · [Fixes](#troubleshooting) · [Recovery](#recovery-and-incidents)

## What connects to what

| Component | Location | What you supply |
| --- | --- | --- |
| Web UI | Pages **or** a dedicated IIS website | Contents of a newly built `dist` folder |
| Permanent database | Supabase hosted PostgreSQL, project targets PostgreSQL 17 | Project URL and publishable key for the browser. A separate database password for administration |
| Google accounts, sessions and staff TOTP | Supabase Auth | Google web client ID and secret in Supabase |
| Requests, profiles, approvals, offers, cases and audit | PostgreSQL private `app` schema | The repository migrations, applied once |
| Evidence and approved images | Private Supabase Storage bucket `evidence` | Created by migration, maximum 2 MB JPEG uploads |
| Writes and signed file links | Supabase Edge Function `exchange` | Exact site origin and Turnstile secret |
| Spam prevention | Cloudflare Turnstile, including on IIS | Public site key at build time and secret in the function |

**Yes, a hosted database is required.** React reads through the Supabase Data API using `public.browse`. The Edge Function checks identity and authorization, then calls the server-only database functions. The website never needs a PostgreSQL connection string, a database password or a service-role key. MongoDB Atlas and SQL Server are unused. Review the [schema and RPC contracts](architecture.md) for details.

**The demo is separate.** `npm run dev` starts a temporary local PostgreSQL database with fictional records and simulated accounts. These are never copied to Supabase. The existing `dist` may contain test settings. Always rebuild it. An empty verified-needs list on the new site is expected.

## 1. Prepare the project

Use [Node.js 24 LTS](https://nodejs.org/en/download) and PowerShell. Open a terminal in the project root. On this PC the folder is

```powershell
Set-Location -LiteralPath 'C:\Users\moham\Desktop\Projects\New folder\Donation-Web-App'
node --version
npm.cmd --version
npm.cmd ci
npx.cmd supabase --version
```

If dependencies already match the lockfile, skip `npm.cmd ci`. Stop the local demo before reinstalling packages or running browser tests. The repository locks Supabase CLI 3.8.0. Its database commands default to **local**. The commands below explicitly select the linked hosted project with `--remote`. If a command fails, resolve it before continuing.

Use free accounts on Cloudflare and Supabase plus an existing Google account. Choose a fresh project for the first deployment. Keep real applications, personal evidence and donations out of the test site. Do not activate upgrades, billing or paid add-ons.

## 2. Reserve one permanent HTTPS address

### A. Cloudflare Pages

Sign in to [Cloudflare](https://dash.cloudflare.com/) and create a Pages Direct Upload project through [Wrangler](https://developers.cloudflare.com/workers/wrangler/commands/pages/). Replace the example with a unique lowercase name. Keep the same PowerShell window open.

```powershell
$PagesProject = 'your-unique-project-name'
npx.cmd --yes wrangler@4.177.0 login
npx.cmd --yes wrangler@4.177.0 pages project create $PagesProject --production-branch main
```

Copy the **actual** assigned production hostname from Workers & Pages. It may have a suffix. Use the stable production URL, never a deployment-specific preview URL. If you already have a Pages project, reuse it and skip creation. Direct Upload works with this repository's GitHub Actions workflow. Cloudflare's built-in Git integration requires a different project if you switch later.

### B. Windows IIS or ASP.NET hosting

Use an empty, dedicated site at the root of an HTTPS hostname such as a provider-issued subdomain. Ask the host to enable Static Content, Default Document, [IIS URL Rewrite 2](https://learn.microsoft.com/en-us/iis/extensions/url-rewrite-module/using-the-url-rewrite-module), custom response headers, HTTPS certificates and HTTP-to-HTTPS redirection. Confirm that you may supply a site-level `web.config`. The web server only serves static files. The backend stays on Supabase. Avoid a virtual directory such as `/karuna/` because asset and callback paths start at the domain root. If the provider requires a compiled .NET application or blocks these settings, choose A.

### Both routes

Set this once, substituting your actual public URL. No trailing slash, path or port unless the site actually uses a nonstandard HTTPS port.

```powershell
$Site = 'https://your-actual-hostname.pages.dev'
$SiteHost = ([uri]$Site).Host
```

The current function accepts one exact browser origin. Use the same scheme and hostname everywhere. If you change domain, update Auth, Google, Turnstile and the Edge Function together.

## 3. Create the hosted database

1. Open [Supabase Dashboard](https://supabase.com/dashboard), create a Free organization or use an existing one, and select **New project**. Choose a suitable region after considering latency and data-transfer requirements. Generate a strong PostgreSQL password and store it in a password manager.
2. From **Connect** or **Project Settings → API Keys**, collect the project reference, the standard URL ending in `.supabase.co` and the [publishable key](https://supabase.com/docs/guides/api/api-keys) starting with `sb_publishable_`. The project reference is the first part of the standard URL. The app validates this specific URL and key format.
3. In the project Data API settings, keep the Data API enabled and expose `public`. Never add `app` to the exposed schemas. Do not create tables or buckets by hand.
4. In PowerShell, authenticate and link the repository. Replace the reference and compare it to the dashboard. Supply a database password only if the CLI securely prompts for it.

```powershell
$ProjectRef = 'replace-with-your-project-reference'
npx.cmd supabase login
npx.cmd supabase link --project-ref $ProjectRef
npx.cmd supabase db push --remote --dry-run
```

5. Review the preview. On a new database it should propose the [SQL migrations](../supabase/migrations/) for schema, rules, commands, reads and private samples. If you see unrelated migrations, an existing database you do not recognize or a history mismatch, stop. Back up any existing project first. After confirming the target, apply them.

```powershell
npx.cmd supabase db push --remote
```

Never run a reset, import `scripts/fixtures.sql` or add `--include-seed` on a hosted database. The local harness uses synthetic Auth tables and roles. Supabase already provides those.

6. In Supabase **SQL Editor** run this read-only check. Expect 25 districts, 9 provinces, both launch flags false, a private bucket and both RPC names.

```sql
select count(*) as districts, count(distinct province) as provinces
from app.locations;
select live, money from app.settings;
select id, public, file_size_limit from storage.buckets where id = 'evidence';
select to_regprocedure('public.browse(text,jsonb)') as read_api,
       to_regprocedure('public.command(uuid,boolean,text,jsonb,uuid)') as write_api;
```

7. Enable [Supabase Cron](https://supabase.com/docs/guides/cron/quickstart) in the dashboard. Run [schedule.sql](../supabase/ops/schedule.sql) once in SQL Editor. Verify the active hourly job with `select jobname, schedule, active from cron.job where jobname = 'karuna-expiry';`. It runs at minute 7 to process expiry, renewal notices and pruning. Confirm successful executions in the Cron dashboard.

## 4. Configure Google sign-in and staff MFA

These are two different redirects. The first sends Google back to Supabase. The second sends Supabase back to your site.

| Setting | Enter |
| --- | --- |
| Google Cloud → Authorized JavaScript origins | Your exact `$Site` |
| Google Cloud → Authorized redirect URIs | Callback copied from the Supabase Google provider panel, normally `https://PROJECT_REF.supabase.co/auth/v1/callback` |
| Supabase Auth → URL Configuration → Site URL | Your exact `$Site` |
| Supabase Auth → Redirect URLs | Two separate entries, `$Site/auth` and `$Site/recover`, expanded to real URLs |

Print the values for copying. Do not paste literal PowerShell variable names into a dashboard.

```powershell
$Site
"$Site/auth"
"$Site/recover"
"https://$ProjectRef.supabase.co/auth/v1/callback"
```

1. In Supabase **Authentication → Providers → Google**, find the callback URL. In [Google Cloud Console](https://console.cloud.google.com/), create or select a project. Configure Google Auth Platform branding, audience and support contact. For testing, add the operator and other approved testers to the test-user list.
2. Create an OAuth client of type **Web application**. Enter the two Google values above. Paste its client ID and secret into the Supabase Google provider, enable it and save. Follow [Supabase's Google setup](https://supabase.com/docs/guides/auth/social-login/auth-google) if Google asks for an audience or verification review.
3. Set the Supabase URLs above. Allow new Google signups for the intended testers. Disable anonymous sign-ins and unused providers. Keep email login disabled in both Supabase and the build until reliable SMTP, email confirmation, rate limits and password recovery are configured and tested.
4. Enable authenticator app [TOTP enrollment and verification](https://supabase.com/docs/guides/auth/auth-mfa/totp) under Auth MFA. Admin and moderator operations require a verified second factor. The local `supabase/config.toml` does not configure the hosted dashboard automatically.

## 5. Set up Turnstile and the backend

1. In [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/) add a **Managed** widget. Enter the hostname from `$SiteHost`, without `https://` or a path. Copy the site key and the secret separately. Turnstile also works with an IIS hostname.
2. In Supabase **Edge Functions → Secrets** add `SITE_ORIGIN` equal to the exact `$Site` and `TURNSTILE_SECRET` equal to the private widget secret. The function uses [Supabase-provided environment variables](https://supabase.com/docs/guides/functions/secrets) for its URL and server key. Confirm the runtime provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Never put either a service-role key or a secret API key in frontend settings.
3. Deploy the repository's [exchange function](../supabase/functions/exchange/index.ts) to the linked project. The API bundler avoids a local Docker requirement.

```powershell
npx.cmd supabase functions deploy exchange --use-api --no-verify-jwt
```

The gateway setting matches this function's design. Anonymous callers can request signed links for approved public images. The function validates Auth tokens itself, checks the origin, verifies [Turnstile on protected submissions](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) and enforces per-user permissions in PostgreSQL. Do not generalize this flag to other functions. Verify the bucket is private and there is no broad `storage.objects` policy granting direct access.

## 6. Connect the frontend and build

Create the local file once. Preserve existing settings if it already exists.

```powershell
if (-not (Test-Path -LiteralPath '.env.local')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env.local'
}
notepad.exe .env.local
```

Fill in these six public values. Replace the examples before building. Use an address monitored by the operator.

```dotenv
VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_WITH_ACTUAL_KEY
VITE_TURNSTILE_SITE_KEY=REPLACE_WITH_PUBLIC_WIDGET_SITE_KEY
VITE_BRAND=Karuna
VITE_CONTACT=operator@example.org
VITE_EMAIL_AUTH=false
```

Every `VITE_` value is visible to visitors. Keep the database password, Google client secret, Turnstile secret, Supabase access tokens and all privileged keys out of this file, Git and screenshots. The project already ignores `.env.local`.

```powershell
npm.cmd run build
Get-ChildItem -Name dist
```

Proceed only after a successful exit. Expect `index.html` for the public homepage, `app.html` for client routes, `assets`, images, `_headers` and `_redirects`. A hosted build reads public settings at build time. Rebuild and publish after changing them. Do not use the local demo server or expose port 5173 as your public website.

## 7. Upload one frontend

### Existing donation-web-app Worker (GitHub)

Cloudflare [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/) handles production pushes to `main` from any machine, including merges on GitHub. Local commits alone do not deploy. The separate manual Pages workflow is for Pages projects only. Supabase releases remain separate.

1. In GitHub **Settings → Applications → Installed GitHub Apps → Cloudflare Workers and Pages → Configure**, keep the repository in the selected list.
2. In the Worker’s **Settings → Builds → Production**, verify the repository, branch `main`, **Disable builds** off, include path `*`, root `/`, build `npm run build` and deploy `npx wrangler deploy`. Set `NODE_VERSION=24` and the public build variables from step 6. Keep private backend credentials in Supabase.
3. Match the pushed commit to its Cloudflare check and active deployment. If no build appeared, check repository access and the disconnection warning first. Run the smoke checks in step 8 against the stable Worker URL. GitHub Actions verification runs independently, so require passing checks before merging to protect production.

### A. Cloudflare Pages

```powershell
npx.cmd --yes wrangler@4.177.0 pages deploy dist --project-name $PagesProject --branch main
```

Alternatively choose the Pages project's **Create deployment** and upload the `dist` folder through the dashboard. Verify that the site's production hostname matches step 2. Use the stable URL for all sign-in tests. The existing [routes](../public/_redirects) and [security headers](../public/_headers) ship in the build. For an existing Git-integrated project, use that project's production deployment method and configure the same public build variables there.

### B. IIS

1. Create a clean, dedicated release directory in your hosting control panel. Keep the previous release for rollback. Copy the **contents** of `dist` to that directory, excluding `_headers` and `_redirects`. Do not upload the repository, `.env.local`, `node_modules`, `.local`, `screenshot` or source SQL.
2. Copy the supplied [IIS web.config](iis/web.config) into the same directory as `index.html` and `app.html`. This file sets MIME types, browser security headers and SPA rewrites while preserving OAuth query strings. Do not overwrite an existing ASP.NET Core application's generated configuration.
3. Point the IIS site at that folder, with read-only access for the website identity. Enable the HTTPS binding and force HTTPS at the host. If using a dedicated static app pool, **No Managed Code** is sufficient. Verify that `/needs`, `/auth` and `/dashboard` work on a hard refresh. IIS does not interpret Cloudflare's route or header files.
4. If your administrator insists on embedding this in an existing ASP.NET Core application, provide them with the build and [Microsoft's static-file guidance](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/static-files). They must integrate the homepage, fallback to `app.html`, headers and HTTPS into that host without intercepting its API routes. That separate integration has not been tested here.

## 8. Verify the deployment

From the same PowerShell session, use the public settings from the build.

```powershell
node --env-file=.env.local scripts/smoke.mjs "$Site"
```

A pass confirms six HTTPS routes, profile preflight, CSP, the anonymous read API and rejection of an anonymous write. It does not test real OAuth, MFA or file access. Manually check these on an isolated staging deployment.

- Open the site in a private window. Expect **Continue with Google**, never the fictional account selector. Sign in, accept both policies and save your profile. Refresh and sign out. Verify the user in Supabase Authentication and the matching UUID in `app.profiles`.
- Test a cancelled Google login. Ensure a normal account cannot reach admin controls. Test captcha expiry. A closed site can still accept sign-ins and verification data. Keep testing restricted to authorized people using fictional information.
- After setting up staff, test one requester, a separate reviewer and a donor. Use a staging site with approved access controls for a full publication test. Confirm a private JPEG stays inaccessible to a different account and a signed link expires. Check that a pledge only changes fulfillment after confirmation.
- Before a real pilot run the automated gates on a clean checkout or GitHub Actions. In a local checkout stop any existing demo on port 5173, run `npx.cmd playwright install chromium firefox webkit` and then `npm.cmd run check`. The automated tests use disposable data. See [validation and outstanding checks](validation.md).

## 9. Create the first administrator

1. Sign in with your own Google account and finish onboarding. In Supabase **Authentication → Users** independently verify your confirmed email and copy your Auth UUID. Do not use a UUID supplied by another person.
2. Open [bootstrap.sql](../supabase/ops/bootstrap.sql). In Supabase SQL Editor prepare **one** transaction as below. Paste the entire file in place of the comment and replace the UUID. Execute the selection together in one SQL Editor session.

```sql
begin;
set local app.bootstrap_member = 'REPLACE_WITH_YOUR_CONFIRMED_AUTH_UUID';
-- Paste the complete bootstrap.sql block here before executing.
commit;
```

3. Refresh the dashboard, select **Verify with authenticator**, enroll your TOTP app and verify the current code. Confirm **Administration** appears. The bootstrap refuses to create a second initial super administrator. Review every subsequent staff appointment independently.
4. Keep **live** and **money** off until the operator checks below are complete. For an approved controlled pilot, open Administration and enable live. Verify publications and offers are enabled only when desired. Approve a qualified requester first and review each need separately. Live makes approved content public. It is not an invitation-only control. Keep money disabled.

## Troubleshooting

| Symptom | Check first |
| --- | --- |
| CLI tries a local database or Docker | Confirm the locked CLI version, linked reference and `db push --remote`. Use `--use-api` for the function. |
| Missing table, function or blank landing page | Check all migrations on the same Supabase project as the public key. Verify Data API access to `public` and whether the Free project is paused. |
| Google redirect mismatch | Google must point at the Supabase callback. Supabase must allow the frontend's exact `/auth` URL. Verify test-user membership. |
| Login works but profile save fails | Check the browser Network tab for `OPTIONS /functions/v1/exchange`. A 404 with `NOT_FOUND` means the function is missing on the targeted project. Deploy it using step 5. For 403 check `SITE_ORIGIN` against the exact browser origin without a trailing slash. For `CAPTCHA`, verify the widget hostname and the paired site key and `TURNSTILE_SECRET`. |
| Cloudflare sends the user to `/app` on sign-in or refresh | Keep the 200 rewrites in `public/_redirects` pointed at `/app`. Workers redirects explicit `/app.html` to its extensionless URL. Rebuild and check that `/auth` and `/dashboard` return 200 directly. |
| Empty listings | Check the live flag, active verified membership, request approval and deadlines. Local fictional data is deliberately absent. |
| Admin menu missing | Check the profile UUID, bootstrap result and AAL2 session. Refresh after successfully verifying the authenticator. |
| IIS 404 on refresh or 500.19 | Verify URL Rewrite 2, static content, the site root and permitted configuration sections. Ask the host about locked settings. |
| Old build or wrong domain | Rebuild with the correct public values and check the production hostname. Preview and production URLs are different origins. |

## Optional GitHub automation

The first manual upload needs no Git remote. For later releases create a private repository, push the reviewed main branch, enable GitHub Actions and configure a protected `production` environment. Store `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_TURNSTILE_SITE_KEY`, `VITE_CONTACT`, `VITE_BRAND` and `PAGES_PROJECT` as environment variables. Use environment secrets `CLOUDFLARE_ACCOUNT_ID` and a scoped `CLOUDFLARE_API_TOKEN` with Pages Edit. Keep email disabled. Run **Quality and release** manually from main with release selected. The [workflow](../.github/workflows/quality.yml) gates Pages deployment, rebuilds the frontend and runs smoke checks. Database migrations and Edge Function releases are separate operator actions. Adjust the smoke URL if Cloudflare assigned a hostname other than the project name followed by `.pages.dev`.

## Operator checklist

Obtain a Sri Lankan professional review of the Personal Data Protection Act No. 9 of 2022 and Amendment No. 22 of 2025, commencement notices, applicable regulations and public-sector requirements using the [Data Protection Authority](https://www.dpa.gov.lk/). Determine controller and processor roles, lawful basis, notice and language requirements, international transfers, retention, rights, emergency contacts, minors, incident reporting and handling of sensitive records. Replace the short policy text with operator-approved notices and version the acceptance process for changes. No legal clearance is implied.

Record an independent callback through the institution’s published switchboard, signatory authority, authorization scope and expiry, registration, a second reviewer for high-risk requests, permission to publish images and a safe handover plan. Obtain governing-body and public-authority consent as applicable. For equipment require receiving-facility approval and safety checks. For money separately confirm applicable fundraising, financial, AML, tax, foreign-contribution, procurement and institutional approvals. Require a verified direct recipient and re-review every changed destination. The platform holds no money and issues no receipts.

## Capacity and monitoring

Check [Supabase pricing](https://supabase.com/pricing), [production checklist](https://supabase.com/docs/guides/platform/going-into-prod), [Pages limits](https://developers.cloudflare.com/pages/platform/limits/) and [Turnstile plans](https://developers.cloudflare.com/turnstile/plans/) before release. Free allowances at review include two active Supabase projects, 500 MB database per project and 1 GB object storage, possible pause after a week of inactivity, 500 Pages builds/month and up to 20 Turnstile widgets. Check the dashboard for pooled egress, Auth and Edge quotas. Do not depend on downloadable managed backups or point-in-time recovery on Free. Avoid paid add-ons and monitor Actions minutes.

Weekly and before campaigns inspect database/storage usage, egress, sign-ins, Edge calls, cron.job_run_details and response times. Check audit bursts, repeated applications, case backlog, unusual destination edits and failed requests daily. Investigate at 70% quota and pause intake before exhaustion. Rotate provider credentials and review npm audit, Deno dependencies and CLI versions monthly. Use correlation IDs in provider logs. Never log JWTs, payloads, evidence, private links or full provider errors. Keep logs access-controlled. Scale by indexing measured slow queries, cursor pagination, precomputed item aggregates and separate public media delivery after authorization review. Avoid unbounded photo loads.

## Recovery and incidents

- Back up before migrations and daily during operation. From a restricted operator machine use [Supabase backup and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) and a compatible pg_dump. Run from the linked repository with encrypted output paths outside the repository. The CLI dump may require Docker. Export roles, schema and data separately, for example `npx.cmd supabase db dump --remote --role-only -f roles.sql`, `npx.cmd supabase db dump --remote -f schema.sql`, `npx.cmd supabase db dump --remote --data-only --use-copy -f data.sql`. Inspect coverage of app, public, auth.users, auth.identities, MFA, cron and storage metadata. Explicitly export missing provider-managed data using supported provider procedures. Credentials, Auth settings and OAuth configuration require separate secure records. Never commit backups.
- A database dump does not include object bytes. Download the private evidence bucket recursively using an authorized operator-only Storage client or CLI, preserving keys, byte counts and a checksum manifest. Encrypt database exports, object files and manifest together under separate access controls. Verify checksums before accepting a backup. Set approved retention and erase old copies, including retired evidence, subject to legal holds. Record last successful time and data-loss window.
- Rehearse quarterly into a fresh isolated project. Block public access. Restore compatible roles, schema and data in order following provider instructions with stop-on-error. Restore identities before referencing profiles. Re-create the private bucket and upload objects through the Storage API without duplicating managed metadata. Reconcile checksums, foreign keys, sequences, record counts, approval versions, fulfillment totals, scheduled jobs, user sessions and anonymous access before switching environments. Revoke sessions and re-enroll MFA when required. The local restore test verifies table data only.
- For a suspected incident disable publications and offers, disable money and set live false for broad withdrawal. Suspend affected accounts and requests. Invalidate sessions, revoke leaked keys, preserve restricted evidence, check recent decisions and allow existing links to expire. Signed URLs last up to 45 seconds. Review the breach with counsel, notify affected parties and authorities as required, and document actions. For an outage pause traffic at Pages if the dashboard is unavailable.
- Roll back Pages to the last compatible deployment. Redeploy the corresponding Edge revision. Prefer forward database fixes and backward-compatible expand/contract migrations. Restore only into an isolated project with an approved cutover and reconciliation plan. Never reset a live project. Reopen after signed incident review.
- For deletion verify the requester and resolve outstanding commitments. Administration anonymizes profile fields, revokes eligibility and triggers Auth soft deletion. Follow up any ERASURE_PENDING event using Auth Admin and the case owner UUID. Check free text, contacts, reports, evidence, storage orphans and backups against retention and legal holds. Remove objects through the Storage API. Only read notifications and idempotency records are automatically pruned. Define evidence and audit retention before accepting personal data.
