# Architecture and contracts

React Router renders a Vite SPA with lazy account, staff and information routes. TanStack Query owns server state. Supabase Auth supplies PKCE sessions, refresh and TOTP. Google is the initial provider. PostgREST exposes a bounded read function. One Deno Edge Function accepts JSON commands and signs authorized Storage reads. PostgreSQL owns validation, state transitions, idempotency and authorization. No client can write domain tables. The local server replaces the Auth and Storage adapters with synthetic identities and in-memory photos and runs the actual migrations.

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : identifies
    PROFILES ||--o| ROLES : elevates
    PROFILES ||--o{ APPLICATIONS : submits
    ORGANIZATIONS o|--o{ APPLICATIONS : represents
    ORGANIZATIONS ||--o{ MEMBERSHIPS : authorizes
    APPLICATIONS ||--o| MEMBERSHIPS : establishes
    RULES ||--o{ APPLICATIONS : governs
    APPLICATIONS ||--o{ REVIEWS : receives
    APPLICATIONS ||--o{ NEEDS : enables
    CATEGORIES ||--o{ NEEDS : classifies
    LOCATIONS ||--o{ NEEDS : locates
    NEEDS ||--o{ VERSIONS : freezes
    NEEDS ||--|{ ITEMS : describes
    NEEDS ||--o| PAYMENTS : directs
    NEEDS ||--o{ UPDATES : reports
    NEEDS o|--o{ MEDIA : supports
    APPLICATIONS o|--o{ MEDIA : proves
    ITEMS ||--o{ CONTRIBUTIONS : fulfills
    CONTRIBUTIONS ||--o{ EVENTS : records
    PROFILES ||--o{ CONTRIBUTIONS : offers
    PROFILES ||--o{ SAVED : bookmarks
    NEEDS ||--o{ SAVED : saved
    PROFILES ||--o{ CASES : files
    CONTRIBUTIONS o|--o{ CASES : disputes
    PROFILES ||--o{ NOTIFICATIONS : receives
    PROFILES ||--o{ RECEIPTS : deduplicates
    PROFILES o|--o{ AUDIT : acts
```

Reference locations use the [Sri Lanka Department of Census and Statistics](https://www.statistics.gov.lk/Resource/en/Population/CPH_2024/CPH2024_Final_Eng.pdf) district structure. Update the reference rows through migrations and retain the nine-province and 25-district tests.

The singleton settings row controls launch, publication, offers, direct money and notification retention. Roles are mapped in the functions. A member can have several authorized capacities. Only appointed staff with a verified AAL2 token can moderate. Admins manage accounts, organizations, categories, procedures and pauses. Only super admins appoint staff and enable public or financial operation. No staff self-review.

## RPC surface

- POST `/rest/v1/rpc/browse` with publishable API key, optional bearer token and `{section,f}`. The context object includes profile, flags, role, unread count and reference data. Public sections are needs and organizations. Need filters are id, org, q, district, province, kind, category, priority, status, since, progress and sort (Latest, Deadline, Progress). Open requests are the default. Use status all for impact history. Pages are zero based, 12 displayed plus one lookahead. No private evidence paths in responses.
- Signed-in sections include applications, mine, incoming, outgoing, saved, notifications and tickets. Staff sections include verification, moderation, cases and disputes. Admin returns accounts, organizations, settings, categories, counts and audit. Domain results are typed in src/model.ts. npm run types regenerates the exposed Postgres signatures from the migrated catalog.
- POST `/functions/v1/exchange` from SITE_ORIGIN with bearer token and `{op,p,nonce,captcha?}`. Nonce is a fresh UUID per user intent. Reuse it with identical p after uncertain outcomes. Renew Turnstile for profile, apply, draft, pledge, file and case. Commands return an id. File requires base64 JPEG in file and p.id equal to nonce, plus application or need and purpose. Send `{media:uuid}` for an authorized 45-second link. Live writes call the server-only command RPC. Never supply actor or assurance from the browser.
- Member commands are profile, apply, submit, draft, transition, update, pledge, move, save, read, case, file and retire_file. Owners can retire draft attachments immediately. The operator purges retained objects after the retention review. Officer commands add verify, transition decisions, approve_update, move dispute decisions and resolve. Administrative commands are suspend, organization, role, settings, rule and category. See forms for exact fields and migrations for authoritative bounds. Unknown fields never update arbitrary columns.
- Example pledge payload is `{"item":"<uuid>","qty":3,"anonymous":true,"message":"Available Saturday"}`. Example move is `{"id":"<contribution uuid>","status":"accepted"}`. Success receipts are retained 90 days. KEY_REUSED indicates a different payload. CAPACITY, ACTIVE_OFFERS, ITEM_LOCKED and INVALID_STATE require refreshed state. FORBIDDEN, SESSION, SUSPENDED and ONBOARD require access changes. INVALID_INPUT, CHECK_REQUIRED, EVIDENCE_REQUIRED and INVALID_IMAGE require corrections. RATE_LIMIT is per account, 45 commands/minute and 30/hour per sensitive operation. SERVICE, NETWORK and STORAGE require confirmation before retry. Errors expose only safe codes and a correlation UUID.
- Only approved, unexpired requesters with active memberships can publish. An edit withdraws publication. Every approval creates an immutable snapshot. Active offers block revision. Historical items retain identity, unit and nondecreasing targets. Replaced recipients require a separate verification and request. Updates require staff approval. Public views also enforce the deadline during scheduler outages.
- Pledges compete for available capacity. Each acceptance locks the parent request and rechecks availability. Accepted, scheduled, delivered and disputed quantities reserve capacity. Only confirmation fulfills an item. Available = target − reserved − confirmed. Request progress is the floor of the equally weighted mean of item percentages. All quantities are whole units with a maximum of one billion per item. Money uses integer LKR cents. The service never processes payments. Only accepted or scheduled donors receive independently reviewed instructions. All donor names remain private even if anonymity is unchecked.
- Cases combine structured reports, appeals, disputes, access and deletion requests. Reviews store private notes separately. Moderation decisions can be appealed through support cases. Account erasure anonymizes the profile and requests a Supabase Auth soft delete. Audit and fulfillment history are preserved. The operator must review retained text, evidence, backups and legal holds manually.
