# منصة قدراتك — Replit run notes

## Start the app

The project uses the existing pnpm workspace with a Vite frontend and Express API.
Install the locked dependencies once:

```bash
pnpm install --frozen-lockfile
```

Use the artifact-owned workflows for normal development:

- `artifacts/qodratak: web` serves the root web preview.
- `artifacts/api-server: API Server` runs the Express backend.
- `artifacts/qodratak-guide: web` serves the guide embedded in the homepage.

Replit injects each service's `PORT` and the web app's `BASE_PATH`. The frontend
proxies `/api` requests and WebSocket upgrades to the API service during
development.

## Current environment

`MONGODB_URI` is configured in Replit Secrets and the API health check confirms a
connected database. The API uses the existing MongoDB
dataset for accounts, progress, questions, subscriptions, and persistent
sessions. Do not replace this URI with a different database or migrate data
without explicit approval. If the secret is unavailable in a development fork,
the app falls back to in-memory preview data, which does not include the
persisted question bank. Preview writes are not durable. Reconnect the existing
database through Replit Secrets before using real accounts or student records.

Quantitative lesson videos and question images are streamed from the existing
Cloudflare R2 bucket. Configure `CLOUDFLARE_R2_ACCOUNT_ID` and
`CLOUDFLARE_R2_BUCKET_NAME` as environment variables, and keep
`CLOUDFLARE_R2_ACCESS_KEY_ID` and `CLOUDFLARE_R2_SECRET_ACCESS_KEY` in Replit
Secrets. The server supports byte-range video requests.
The imported workspace has the R2 account and bucket settings, but not the two
R2 credential secrets; protected bucket media is unavailable until they are supplied.

Optional features such as AI assistance, email, OAuth, payments, WebAuthn, and
push notifications require their corresponding environment variables. The
available example is `artifacts/api-server/.env.example`.

Do not place credentials in the repository. Use Replit Secrets for all
environment values.

## Architecture decisions

### WhatsApp pairing persistence

- With MongoDB connected, Baileys credentials and Signal keys are AES-256-GCM
  encrypted in the existing database, separate from application releases. A
  renewable lease permits one active connection per session namespace, preventing
  overlapping deployments from fighting over the same pairing.
- Keep `WHATSAPP_SESSION_ENCRYPTION_KEY` (32+ characters) stable in Secrets.
  If absent, `SESSION_SECRET` is used; changing whichever key was used makes
  the stored session unreadable. Restore the original key rather than deleting
  saved data. Switching keys requires an explicit migration.
- The default namespace is `primary` in production and `development` elsewhere.
  `WHATSAPP_SESSION_ID` can override it. Do not share a namespace between preview
  and production pointing at the same database.
- Existing `.whatsapp-auth` files are imported only when no persistent snapshot
  exists. They are never removed by restart, disconnect, import, or remote
  logout. Confirmed administrator unlink clears the snapshot and legacy files;
  a tombstone prevents an old file copy from re-importing a cleared session.
- First-time migration needs access to the old server's local credentials before
  replacing that server. Files already lost during an older deployment cannot be
  recovered by this change; pair the phone once if no copy remains.
- Without MongoDB, only development can use local session files, and the admin
  screen explicitly warns that this is not deploy-safe persistence. Production
  refuses a local fallback. Do not link the real service phone in that mode.
- Graceful shutdown closes the transport and releases ownership without logout.
  An abrupt crash releases ownership after at most 90 seconds. The socket may
  briefly reconnect during a release; this does not keep a live connection
  running on a completely separate host.
- Restart/transient disconnects preserve pairing. WhatsApp itself may revoke a
  device; this is shown as requiring re-pair, never as permission to erase files.
- Focused offline verification (no database or real WhatsApp messages):
  `pnpm --filter @workspace/scripts exec tsx --test $PWD/artifacts/api-server/test/whatsapp-session-lifecycle.test.ts`
  and `node --test artifacts/qodratak/scripts/admin-whatsapp-theme.test.mjs`.

- The imported React/Vite frontend remains the root preview, while the imported
  Express API runs as a separate local service.
- The shared Replit proxy routes `/api` and `/ws` to the API service.
  The imported Vite configuration also retains its existing local API/media proxy.
- The API intentionally keeps its local in-memory fallback for previews when
  MongoDB/PostgreSQL credentials are not configured.


## Product

_Describe the high-level user-facing capabilities of this app once they exist._


## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server manually (requires `PORT`)
- `pnpm --filter @workspace/qodratak run dev` — run the web app manually (requires `PORT` and `BASE_PATH`)
- `pnpm run typecheck` — full typecheck across all packages
- For a frontend-only check after a fresh install, run `pnpm run typecheck:libs`
  before `pnpm --filter @workspace/qodratak run typecheck`.
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required preview secret: `SESSION_SECRET`
- Required persistent-data secret: `MONGODB_URI`
- Optional one-time preview admin password reset: `ADMIN_RECOVERY_TOKEN` (32–512 characters; remove it after use)
- Required R2 media settings: `CLOUDFLARE_R2_ACCOUNT_ID`, `CLOUDFLARE_R2_BUCKET_NAME`,
  `CLOUDFLARE_R2_ACCESS_KEY_ID`, and `CLOUDFLARE_R2_SECRET_ACCESS_KEY`
- Without MongoDB, `/api/healthz` intentionally returns HTTP 503 even while
  the API serves the development preview. Do not treat this preview as ready
  for production or as a copy of the existing student dataset.


## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._


## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._


## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._


## Stack

- pnpm workspaces, Node.js 20, TypeScript 5.9
- API: Express 5
- DB: MongoDB/Mongoose for API data and sessions; the workspace also retains Drizzle modules
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)


## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
