# ladno

[Критерии готовности к закрытой бете](LAUNCH.md).

## Deploy and verify

The manually dispatched **AI connectivity smoke test** workflow (explicit `deploy: true`) deploys a version of the existing Cloudflare Worker `ladno` and generates one recipe. Set the repository Actions secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Use a Cloudflare account API token with `Individual Workers Editor` for `ladno`. The workflow keeps the existing Worker secrets and bindings and does not change routes or create a Worker.

**Full weekly AI acceptance** is manually dispatched with `paid_acceptance: true` after a successful smoke test for the deployed version. It generates 21 dishes with a synthetic profile and checks cooking steps, dietary exclusions, serving quantities, and the total cost of whole packages. Both workflows record sanitized results under `diagnostics/`.

The Worker renders AI cooking instructions from validated actions and ingredient IDs. To check the allergy regression locally, run `node --test`. The browser retains validated days for 48 hours and reuses them when the profile, catalog, and backend match.

## Production security and release gate (v8)

Before deploying this branch to the production Worker, create a Cloudflare Turnstile widget for `anufriev163.github.io` and configure these Worker bindings (do not commit secret values):

- `TURNSTILE_SITE_KEY`: public site key (plain variable or secret binding).
- `TURNSTILE_SECRET`: server-side verification secret.
- `SESSION_SIGNING_KEY`: independently generated random secret (at least 32 bytes).
- `MENU_TEST_KEY`: separate random diagnostic secret, also stored as the repository Actions secret with the same name.
- `ANYMODEL_API_KEY`: existing provider secret.

The Worker fails closed when verification is required but configuration is incomplete. The deployment workflow checks binding names before activating a version. CI sends the diagnostic key only to the project API and uses a separate durable quota. The public browser never receives the diagnostic key. The public limit remains 50 AI requests/day, with a separate cap of 12 diagnostic requests/day and at most four concurrent requests in each namespace; review total provider spend before increasing limits.

Unrecognized custom food names remain user wishes, not validated ingredients. Only the curated catalog is eligible for generation. The frontend uses only the configured Cloudflare menu Worker. It never falls back to the retired Railway endpoint or to the frontend host. Price estimates remain based on a snapshot/reference catalog, not live local inventory.

Run `node --test` before deployment. Live production smoke and weekly acceptance must only run on main after the security bindings have been configured. No PR checks call the paid provider.

## Durable weekly jobs (v9)

A weekly job is generated one day at a time by the SQLite-backed `MenuJob` Durable Object. Alarms continue processing after the client disconnects. The client stores a random recovery capability; the server stores its digest and a pseudonymous IP identity, never the raw IP. A task may be recovered on the same browser and network for up to 48 hours; changing networks can make it inaccessible until returning to the original connection. The queue allows one active job per IP identity and five starts per UTC day. Completed or failed state is kept until acknowledged, cancelled, replaced, or expired. After a successful local save, the client acknowledges the job so the server can delete it. One explicit retry of a recoverable failed job is allowed without repeating completed days. Cancellation stops new requests; a provider request already sent may still be charged. An interruption during a paid provider request may require a bounded retry.

The existing production and diagnostic daily limits are unchanged. Diagnostic jobs require `MENU_TEST_KEY` and use separate Durable Object and quota namespaces. The live weekly acceptance workflow starts a diagnostic job, verifies idempotent start, polls progress, revalidates the final 21 recipes on both server and client and acknowledges or cancels the job. It uses no real user profile.

### Required migration before v9 production deployment

The new `MenuJob` class requires the v2 SQLite migration in `wrangler.toml`. A lifecycle migration cannot be applied through `wrangler versions upload`. The automatic smoke deployment intentionally stops with `job_migration_required` until the MENU_JOB binding exists. After configuring the v8 security bindings, validate in a separate staging Worker with a separate quota and synthetic credentials. Only then, with explicit release approval, run `npm audit --audit-level=high && npm ci --ignore-scripts` and then `./node_modules/.bin/wrangler deploy --config wrangler.toml --name ladno` against the existing Worker to apply v2; do not delete or recreate MENU_QUOTA. Then manually run the smoke workflow with `deploy: true` and, after success, manually dispatch the full weekly workflow with `paid_acceptance: true`. Retain the main-branch release gate until both pass. The migration and live paid tests have not been executed by this branch work.

Reference: https://developers.cloudflare.com/workers/versions-and-deployments/deployment-management/#durable-object-migrations

## v10: authoritative portions and single AI backend

- The Worker owns upper limits for all 38 standard ingredients and the curated expanded catalog. Browser-provided limits may narrow these bounds, never enlarge them. Direct single-day parts can retain remaining weekly limits for standard products; the separate daily/serving caps still apply. New durable jobs additionally enforce the period cap for the number of selected days.
- Optional biometric data is rejected by the Worker, not forwarded. Package sizes and quantity limits must be integers.
- Railway is static-only in this branch; its old menu, session and job API endpoints return HTTP 410. After the new protected Worker is verified, redeploy or disable the old Railway service and revoke its provider key if that credential is independently issued. Do not revoke a key used by the active Worker. Until the Railway redeploy, the old deployed endpoint is not fixed.
- Catalog lookup (uncached) and Turnstile verification use separate auxiliary quotas, not the paid AI budget. The defaults are 12 and 6 requests per IP per minute, respectively, and global caps of 120 and 60.
- Production Worker deployment is manual, main-only, and requires explicit `deploy: true`. Offline CI runs on main and audit branches. GitHub Pages/Railway may have their own automatic deployment settings; keep this draft separate until staging and acceptance are complete.

The 50 production and 12 diagnostic daily AI limits remain unchanged. No production migration, deploy, paid test, or secret rotation was performed as part of this patch.

## v11: reproducible frontend and menu variety

Frontend editing now starts in `src/`: shell, stylesheet, catalog and recipes, profile/storage, shopping/preferences, menu engine, AI generation, views, and interaction. The seven JavaScript source sections still share one runtime scope; this is a low-risk source separation, not an ES-module conversion. Their concatenation and the template produce the single deployable `index.html` with no dependencies. Run `npm run build` after source edits, commit the output, and use `npm test` to check byte-for-byte reproducibility and regression tests. Do not edit the generated index directly.

The durable job and browser day-by-day compatibility path now send up to six recent canonical ingredient combinations (bounded to 190 characters) to guide variety. Repeat combinations are reported as an informational metric in the menu; they are not hard failures, because limited budgets and exclusions may make repetitions reasonable. The Worker rejects oil-only recipes. These changes do not certify nutritional adequacy or prove improved live model quality; real provider acceptance remains required.

No production deploy or paid request was performed.

## v12: user-supplied local quotations and exact cart totals

The shopping screen supports one explicitly selected retailer and city/area with user-entered price per package or weighted quantity. Quotations are local-only, valid for seven days, scoped to a selected store, and clearly labeled as manual. Changing scope requires confirmation and clears the previous book. No region/address is sent to the model; only the calculation rate and purchase unit are included. Expired quotations revert to reference/estimated prices. This is not a live regional retailer integration or stock check. Cart and server validation round each line to kopecks, then sum integer kopecks. The public reference freshness is based on the observed date, not the date a record was checked. Production deployment remains blocked pending staging and live acceptance.

## v13: portable profile backup

JSON export/import uses schema 1 with a strict allowlist, nested validation and bounds for household size, restrictions, preferences and pricing. Imports preserve known allergies and unknown custom allergy names (the latter still block unsafe automatic generation). A backup restores the questionnaire and valid local quotes, not menus, purchased checkmarks or active server jobs; exported data excludes recipes, resume state and recovery capabilities. The user must confirm replacement, and an active generation blocks import. No cloud account or automatic sync has been introduced. Imported price rows must pass the same local validity checks as manually entered quotes.

## v14: queue concurrency and release gates

State changes and alarm scheduling are transactional. Cleanup retains the current day's start counter and a cancellation tombstone. A late provider response cannot replace a different job; missed replacement alarms are re-armed. Regression tests use a serialized in-memory storage model, including 20 simultaneous start requests, cancellation races and provider completion after replacement. This does not substitute for staging on the actual Durable Object platform.

The WebKit CI browser was upgraded from Playwright 1.56.1 to 1.57.0 because the upstream release addresses the navigation/reload crash described in https://github.com/microsoft/playwright/issues/43949. The browser test still performs real reloads.

Production smoke now requires a successful Offline PR checks workflow for the exact main commit, including browser checks. The weekly workflow no longer runs automatically: it requires an explicit paid acceptance flag and a matching successful deployment smoke report for the expected Worker version. This prevents a skipped smoke run from silently launching a paid test. These are repository-side release safeguards, not evidence of deployment.

### Release checklist
- [ ] Green offline CI for the release commit.
- [ ] Separate staging Worker with synthetic data, its own quota and verification keys; verify the migration and concurrent-job behavior.
- [ ] Explicit approval for the production migration and deployment; verify bindings without exposing secret values.
- [ ] Manual deployment smoke with `deploy: true`, then weekly acceptance with `paid_acceptance: true`.
- [ ] Retire the obsolete Railway AI endpoint after the protected backend passes.
- [ ] Verify on physical iOS/Android devices, monitor provider spend and errors, and document remaining limitations (manual local prices, no account sync).

## v15: Haiku 5.5 provider switch

The production candidate requests `claude-haiku-5-5` through the existing AnyModel endpoint, with `thinking: {type: 'disabled'}` and bounded JSON output. DeepSeek-specific `reasoning_effort: 'none'` is omitted. Recipe, diet, quota and budget validation are unchanged. The smoke and weekly acceptance workflows require the v15 release and the new requested model; the smoke still rejects observed reasoning. No successful live Haiku request or deployment is assumed until the diagnostic report confirms it.

## v16: cooking step contamination checks

Structured steps track contamination introduced by uncooked animal ingredients or flour during mixing, blending, or combined cutting. A contaminated ingredient must undergo a later heat step before serving or completion; washing raw animal ingredients is rejected. This covers the curated raw meat and fish IDs. The deterministic replacement for rejected steps remains enabled and no longer suggests frying flour in water. These are structural checks on represented ingredients/actions, not validation of physical food handling, temperature, cooking time or nutritional adequacy. Guidance: https://www.cdc.gov/food-safety/prevention/index.html and https://www.foodsafety.gov/keep-food-safe/4-steps-to-food-safety. Full paid weekly acceptance and release are separate from these regression checks.

### Purchase check integrity

Checked shopping items now retain the quantity and unit that the user marked as bought. A larger purchase requirement or changed unit clears that check; a smaller requirement preserves it. Existing ID-only checkmarks are migrated once using the current basket because the original purchased quantity is unavailable. New menus still reset all purchase checks. The browser test changes a manually entered package size to 5000 g and verifies the reset survives reload. Menus with unpriced items now warn that budget compliance has not been established, even before opening the shopping tab. This remains a reference/manual price calculation, not a confirmed checkout total.

### Durable job recovery

Read-only status polling retries network errors, malformed replies, and temporary HTTP failures at most twice (1s and 2s backoff). It never automatically repeats a paid job start or retry as part of this recovery loop. An explicit not-found response on an unconfirmed start still uses the existing idempotent start protocol. Profile/catalog or backend mismatch no longer implicitly cancels a saved server job; the user must restore the original parameters or explicitly cancel. Browser history navigation detaches an active durable job from local polling rather than cancelling it, although changing weekly questionnaire parameters may still prevent resuming until restored. The client does not guarantee resumption after an IP change or expiry of the 48-hour token. Offline tests mock status responses; live provider acceptance is separate.

### Quota concurrency and midnight rollover

The UTC reset clears only the daily spending counter, retaining unexpired active leases, request IDs and rolling IP limits across midnight. A stale alarm handler cannot reschedule a different replacement job through its early scheduling path. Offline stress tests use serialized in-memory transactions with 100 concurrent reservations; these do not measure Cloudflare platform throughput or live provider capacity.

### API input and polling security

Job status requests (including unknown recovery tokens) now use an independent quota of 60 per IP and 600 globally per minute. Cancellation and acknowledgement remain available even if polling is throttled. Session verification requires application/json and rejects oversized and malformed UTF-8 bodies before calling Turnstile. These auxiliary limits do not consume the AI quota. GitHub Pages shares an origin across repositories under the account, so localStorage is not isolated from other same-origin applications; a dedicated origin is recommended before broader deployment. No credentials were changed.

External product suggestions are now requested only by an explicit search button. Typing in the local product search does not automatically transmit the text to Open Food Facts. The search interface describes the disclosure before the user chooses the external lookup.

### v16 release evidence

Offline checks include Chromium and WebKit, structured recipe and portion validation, purchase checks, storage recovery and ambiguous network mutation recovery. The paid weekly workflow now requires a successful deployment smoke report with the same SHA-256 fingerprint of worker.mjs, wrangler.toml, index.html and server.mjs. Diagnostic report commits do not invalidate that fingerprint; any modification to those release files requires a new smoke test. This ties repository evidence to release inputs, not a cryptographic attestation of the live deployed Worker. The smoke deployment also checks the existing MENU_QUOTA binding. Production deployment, live weekly acceptance and real-device checks remain separate release gates.

### Read-only infrastructure preflight

The Infrastructure preflight workflow runs on audit-branch pushes (or manual dispatch), with no credentials, deployment, paid AI calls, or writes to production. It probes the public Worker version and Pages HTML, reports CORS and declared capabilities, and compares the deployed Worker version with the candidate. A successful probe is not a staging or paid acceptance test. A version mismatch is reported as an expected pre-release condition; missing or unreachable services are reported separately. Use the job summary and sanitized JSON artifact to assess the next release gate. Production binding verification remains a separate authorized operation.

### Local staging runtime (no deployment)

The `Local staging runtime` workflow runs the unchanged Worker in Miniflare/workerd using actual local SQLite Durable Object storage and automatic alarms. All outbound Worker requests are intercepted; only a synthetic model response is returned, with no external provider calls or real credentials. It verifies seven days and 21 meal slots, exact provider-call count, duplicate start, authorization, foreign-token rejection and acknowledgement cleanup. Locally run `npm ci --ignore-scripts` and `node scripts/staging-runtime.mjs`. This is a local runtime integration gate, not a deployed Cloudflare staging Worker, live model acceptance or proof of production migrations.

### Browser-to-runtime E2E

The staging workflow runs Chromium and WebKit in mobile viewports against the unmodified frontend and Worker using a test-only request router. Run locally with `node scripts/staging-browser.mjs chromium` or `node scripts/staging-browser.mjs webkit`. The browser exercises weekly setup, a signed session (synthetic Turnstile), a lost start response, page reload and resume, 21 meal slots, acknowledgement cleanup and persisted shopping checks. All browser requests are intercepted and Worker egress is limited to synthetic verification/provider responses. This does not exercise a live Turnstile widget, paid AI or a deployed Worker.

### CI dependency audit

The `CI dependency audit` workflow audits the checked-in tooling lockfile used by the local runtime and offline browser checks, without installing packages or running lifecycle scripts. It saves the lockfile and npm audit JSON as short-lived artifacts, reports vulnerability counts, and fails on high or critical findings or audit failure. Application code has no runtime npm dependencies. Miniflare's `ws` is pinned to 8.23.0 for [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr); remove the override once upstream includes a patched version and verify with npm audit. The production smoke workflow also audits this lockfile before installing and invoking its local Wrangler binary. Independently installed tooling is not covered. Never run `npm audit fix --force` automatically.

The dependency audit on the former Wrangler 4.44.0 resolution reported six high-severity affected packages (Wrangler, Miniflare, sharp, undici, ws and zod). All Wrangler commands now pin npm's proposed 4.170.0 fix; the updated audit and local runtime/browser checks must pass before this change is accepted. No automatic force-fix or live deployment was run.

## v17 candidate: DeepSeek V4.1 Flash

The audit-branch candidate uses the exact [AnyModel model ID](https://anymodel.org/en/pricing) `ds/deepseek-v4.1-flash` in both environments, with bounded JSON generation and no automatic provider fallback. Existing safety, budget, quota and session validations remain unchanged. The production smoke requires a valid recipe and no observed reasoning; weekly acceptance rejects previous Haiku evidence and checks the exact candidate fingerprint. Model diagnostics describe the requested model, not an independent provider attestation.

This is not a production deployment. Leave the existing paused staging pilot untouched until its continuation and cleanup are verified. Before a production migration, confirm that pending jobs can be completed without interrupting users, verify the rollback baseline and recheck the weekly acceptance prerequisites. Local integration tests use synthetic provider replies.

## v18: Laguna XS 2.1

The Worker pins the [zero-price AnyModel model](https://anymodel.org/en/pricing) `am/laguna-xs-2.1` with no fallback to another model. The same recipe, portion, budget, quota, and security checks still apply. The production version route identifies the requested model. Measure live generation speed before changing the weekly job structure.

### Saved shopping list without a connection

The public GitHub Pages app prepares an offline copy after a successful visit in the same browser. The service worker is scoped to `/ladno/` and stores only the publicly served HTML shell. Menu, shopping marks and profile remain in browser storage, not in the service-worker cache. Generating new menus and refreshing prices still need an internet connection. If browser site data is cleared, open the site online again. Test this flow with `node scripts/browser-offline-shopping.mjs`.
