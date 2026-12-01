# ladno

## Deploy and verify

The **AI connectivity smoke test** workflow deploys a version of the existing Cloudflare Worker `ladno` and generates one recipe. Set the repository Actions secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Use a Cloudflare account API token with `Individual Workers Editor` for `ladno`. The workflow keeps the existing Worker secrets and bindings and does not change routes or create a Worker.

**Full weekly AI acceptance** automatically runs after a successful smoke test and can also be started manually. It generates 21 dishes with a synthetic profile and checks cooking steps, dietary exclusions, serving quantities, and the total cost of whole packages. Both workflows record sanitized results under `diagnostics/`.

The Worker renders AI cooking instructions from validated actions and ingredient IDs. To check the allergy regression locally, run `node --test`. The browser retains validated days for 48 hours and reuses them when the profile, catalog, and backend match.

## Production security and release gate (v8)

Before deploying this branch to the production Worker, create a Cloudflare Turnstile widget for `anufriev163.github.io` and configure these Worker bindings (do not commit secret values):

- `TURNSTILE_SITE_KEY`: public site key (plain variable or secret binding).
- `TURNSTILE_SECRET`: server-side verification secret.
- `SESSION_SIGNING_KEY`: independently generated random secret (at least 32 bytes).
- `MENU_TEST_KEY`: separate random diagnostic secret, also stored as the repository Actions secret with the same name.
- `ANYMODEL_API_KEY`: existing provider secret.

The Worker fails closed when verification is required but configuration is incomplete. The deployment workflow checks binding names before activating a version. CI sends the diagnostic key only to the project API and uses a separate durable quota. The public browser never receives the diagnostic key. The public limit remains 50 AI requests/day, with a separate cap of 12 diagnostic requests/day and at most four concurrent requests in each namespace; review total provider spend before increasing limits.

Unrecognized custom food names remain user wishes, not validated ingredients. Only the curated catalog is eligible for generation. The old Railway implementation is not selected by the frontend because it does not advertise structured recipe validation. Price estimates remain based on a snapshot/reference catalog, not live local inventory.

Run `node --test` before deployment. Live production smoke and weekly acceptance must only run on main after the security bindings have been configured. No PR checks call the paid provider.
