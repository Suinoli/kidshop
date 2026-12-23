# Railway Deployment Guide (Production)

ShopKid runs completely on Railway:

| Service | What it is | Source | URL |
|---|---|---|---|
| `Postgres` | Managed PostgreSQL | Railway template | internal |
| `shopkid-api` | FastAPI backend | `apps/api/Dockerfile` | https://shopkid-api-production.up.railway.app |
| `pos` | POS web app (Nx/Vite static) | `npx nx build pos` | https://pos-production-638f52ac.up.railway.app |
| `storefront` | Customer storefront (Nx/Vite static) | `npx nx build storefront` | https://storefront-production-6e22c59b.up.railway.app |

- **Railway project:** `zonal-encouragement` (`8cf279ac-fb91-440a-a229-b339ff5c4543`)
- **Environment:** `production`
- **GitHub source:** `Suinoli/kidshop`, branch `main`
- **API base URL:** `https://shopkid-api-production.up.railway.app/api/v1`

> You can rename the project to `shopkid` in the Railway dashboard (Settings → General).
> The helper scripts target it by ID, so renaming does not break them.

---

## 1. Architecture

```
                ┌──────────────────────────────────────────────┐
 Browser ──────▶│ pos        (static Node server, /healthz)    │
                │ storefront (static Node server, SPA fallback)│
                └───────────────────────┬──────────────────────┘
                                        │ VITE_API_URL (baked at build time)
                                        ▼
                ┌──────────────────────────────────────────────┐
                │ shopkid-api  (Docker: apps/api/Dockerfile)   │
                │ FastAPI + uvicorn, AUTO_CREATE_TABLES=true   │
                └───────────────────────┬──────────────────────┘
                                        │ DATABASE_URL=${{Postgres.DATABASE_URL}}
                                        ▼
                ┌──────────────────────────────────────────────┐
                │ Postgres (Railway managed)                   │
                └──────────────────────────────────────────────┘
```

The frontends are Vite static builds served by `scripts/railway/static-server.mjs` — a zero-dependency Node server that:
- serves `dist/apps/<app>` on Railway's `$PORT`,
- returns `200 ok` on `/healthz`,
- falls back to `index.html` for deep links (`/product/1`, `/cart`, `/checkout`, `/order/:ref`).

---

## 2. CI/CD flow

```
push / merge to main (Suinoli/kidshop)
        │
        ├─▶ GitHub Actions  .github/workflows/ci.yml
        │     • API tests (pytest)
        │     • Builds pos, seller, storefront
        │
        └─▶ Railway (source.checkSuites = true)
              Waits for CI checks, then builds & deploys only changed services:
                apps/api/**        → shopkid-api
                apps/pos/** + shared → pos
                apps/storefront/** + shared → storefront
```

- Each service has **watch patterns** so unrelated changes do not rebuild everything.
- `source.checkSuites = true` means Railway **does not deploy until GitHub checks pass**.
- No deploy secrets are needed: Railway is connected to the GitHub repo directly.

> **Important:** the Railway services are wired to `Suinoli/kidshop@main`.
> Push/merge to that repo's `main` branch for automatic deployment.

### Manual redeploy (after the code is on `main`)

```bash
npm run railway:deploy              # api + pos + storefront
npm run railway:deploy -- api       # one service
npm run railway:deploy -- pos storefront
```

### Deploy local uncommitted code (escape hatch)

```bash
bash scripts/railway/deploy.sh --local api
bash scripts/railway/deploy.sh --local pos
```

`railway up` uploads the local tree (`.railwayignore` excludes `node_modules`, `dist`, `.venv`, `.env`, etc.).

---

## 3. First-time setup (already done — kept for reproducibility)

Everything is scripted in `scripts/railway/provision.sh` (idempotent).

```bash
# 1. Authenticate the Railway CLI with the new account
railway login
railway whoami

# 2. Create/repair Postgres, services, variables, domains, build settings
npm run railway:setup
```

What provisioning configures:

### `shopkid-api`
| Config | Value |
|---|---|
| `source.repo` / `source.branch` | `Suinoli/kidshop` / `main` |
| `source.rootDirectory` | `/apps/api` |
| `build.builder` | `DOCKERFILE` (`apps/api/Dockerfile`) |
| `deploy.healthcheckPath` | `/health` |
| `source.checkSuites` | `true` |
| `build.watchPatterns` | `["apps/api/**"]` |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `AUTO_CREATE_TABLES` | `true` (creates schema on boot) |
| `SEED_DEMO` | `true` (seeds demo shops + employees) |
| `JWT_SECRET` | auto-generated 48-char secret |
| `CORS_ORIGINS` | `https://pos-production-638f52ac.up.railway.app,https://storefront-production-6e22c59b.up.railway.app` |

### `pos` and `storefront`
| Config | Value |
|---|---|
| `build.builder` | `RAILPACK` |
| `build.buildCommand` | `npx nx build <app> --configuration=production` |
| `deploy.startCommand` | `node scripts/railway/static-server.mjs dist/apps/<app>` |
| `deploy.healthcheckPath` | `/healthz` |
| `source.checkSuites` | `true` |
| `build.watchPatterns` | app folder + `libs/shared/**` + lockfile/config + `scripts/railway/**` |
| `VITE_API_URL` | `https://shopkid-api-production.up.railway.app/api/v1` |
| `NX_DAEMON` | `false` |
| `RAILPACK_NODE_VERSION` | `20` |
| `RAILPACK_NODE_NPM_INSTALL` | `npm ci --include=dev` |

> `VITE_API_URL` is baked into the frontend bundle at build time. If the API domain
> changes, update the variable and redeploy the frontends.

---

## 4. Everyday commands

```bash
npm run railway:status              # services, domains, deployment state, health
npm run railway:logs                # API runtime logs (150 lines)
npm run railway:logs -- pos         # POS logs
npm run railway:logs -- storefront --build
npm run railway:deploy              # redeploy all from main
npm run railway:deploy -- storefront
npm run railway:seed                # import products.csv + customers.csv
DRY_RUN=1 npm run railway:seed      # validate CSV import only
```

Under the hood (plain Railway CLI):

```bash
railway link --project 8cf279ac-fb91-440a-a229-b339ff5c4543 --environment production
railway status
railway service list --json
railway deployment list --service shopkid-api --limit 5 --json
railway logs --service shopkid-api --lines 200
railway logs --service pos --build --lines 200
railway redeploy --service shopkid-api --from-source --yes
railway variable list --service shopkid-api --json
railway variable set CORS_ORIGINS='https://a.example,https://b.example' --service shopkid-api
```

### Database

```bash
# open a psql shell against production
railway connect Postgres

# run the schema reconcile + demo seed (from a machine with DB access)
railway run --service shopkid-api python -m app.cli seed
```

Because `AUTO_CREATE_TABLES=true` and `SEED_DEMO=true`, the first API boot creates
tables and demo shops/employees. Products and customers are imported separately:

```bash
npm run railway:seed
```

Demo logins (password `demo1234`): `admin@s1.shopkid.test`, `manager@s1.shopkid.test`,
`cashier@s1.shopkid.test`, `admin@s2.shopkid.test`.

> **Production hardening:** set `SEED_DEMO=false` after initial seeding and replace
> the demo passwords, or create your own staff accounts and disable demo users.

---

## 5. Environment variables reference

| Service | Variable | Notes |
|---|---|---|
| `shopkid-api` | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (reference, do not paste) |
| `shopkid-api` | `JWT_SECRET` | random ≥32 bytes |
| `shopkid-api` | `AUTO_CREATE_TABLES` | `true` runs additive schema sync on boot |
| `shopkid-api` | `SEED_DEMO` | `true` seeds demo shops/employees |
| `shopkid-api` | `CORS_ORIGINS` | exact frontend origins, comma-separated |
| `shopkid-api` | `CORS_ORIGIN_REGEX` | optional regex for preview origins |
| `pos` / `storefront` | `VITE_API_URL` | API base **including `/api/v1`** — build-time |
| `pos` / `storefront` | `NX_DAEMON` | `false` |
| `pos` / `storefront` | `RAILPACK_NODE_VERSION` | `20` |
| `pos` / `storefront` | `RAILPACK_NODE_NPM_INSTALL` | `npm ci --include=dev` |

Change a variable:
```bash
railway variable set KEY=value --service shopkid-api
```
Railway redeploys automatically on variable changes (unless `--skip-deploys`).

---

## 5.1 Custom domains (fancyfawn.in)

| Domain | Service | Status |
|---|---|---|
| `fancyfawn.in` | `storefront` | custom domain added on Railway |
| `app.fancyfawn.in` | `pos` | custom domain added on Railway |

Railway requires **both** a `CNAME` and a `TXT` record for every custom domain.
Check the current required values any time with:

```bash
npm run railway:domains
railway domain status fancyfawn.in --service storefront --json
railway domain status app.fancyfawn.in --service pos --json
```

### Records currently required

**Storefront — `fancyfawn.in`**
| Type | Name (GoDaddy) | Value |
|---|---|---|
| CNAME | `@` | `and522wq.up.railway.app` |
| TXT | `_railway-verify` | `railway-verify=5ed234d946927ec42086937d8b069e277ef41bf9bdc63d91aa571fe51e07f99b` |

**POS — `app.fancyfawn.in`**
| Type | Name (GoDaddy) | Value |
|---|---|---|
| CNAME | `app` | `x9wmbe6f.up.railway.app` |
| TXT | `_railway-verify.app` | `railway-verify=be7ecf38818c360bd6d8d761a3ded5d928c21dea8b1ffdeee82cdcfee53d9272` |

> Both CNAME and TXT are required — without the TXT, Railway returns 404 even
> after the CNAME resolves. SSL certificates are issued automatically (usually
> within an hour of DNS verification).

### GoDaddy setup

**`app.fancyfawn.in` (subdomain) — works directly in GoDaddy**

1. GoDaddy → **My Products → DNS** for `fancyfawn.in`.
2. Add a **CNAME** record: Name `app`, Value `x9wmbe6f.up.railway.app`.
3. Add a **TXT** record: Name `_railway-verify.app`, Value (the token above).
4. Wait for `railway domain status app.fancyfawn.in --service pos --json` to show `verified: true`.

**`fancyfawn.in` (apex/root) — GoDaddy limitation**

GoDaddy does not support CNAME flattening / ALIAS records at the root, which
Railway needs for an apex domain. Choose one of:

**Option A — Move DNS to Cloudflare (recommended, keeps the domain at GoDaddy)**
1. Create a free Cloudflare account, add `fancyfawn.in`, copy the two
   Cloudflare nameservers.
2. In GoDaddy → **Nameservers** → **Change** → enter the Cloudflare nameservers.
3. In Cloudflare DNS add:
   - `CNAME` `@` → `and522wq.up.railway.app` (Proxy: **on**, orange cloud — Cloudflare flattens it)
   - `TXT` `_railway-verify` → the storefront token above
   - `CNAME` `www` → `@` (Proxy: on) if you also want `www.fancyfawn.in`
4. Cloudflare → **SSL/TLS → Overview** → set mode **Full** (not Full Strict).
   Enable **Universal SSL** under **SSL/TLS → Edge Certificates**.
5. Wait for Railway to verify the domain; SSL is issued automatically.
6. (Optional) Cloudflare **Bulk Redirects**: `https://www.fancyfawn.in/*` → `https://fancyfawn.in/*` (301).

**Option B — Stay on GoDaddy (use `www` + forwarding)**
1. Add `www.fancyfawn.in` as a custom domain on the `storefront` service in Railway:
   `railway domain www.fancyfawn.in --service storefront --json` (note the extra TXT/CNAME it returns).
2. In GoDaddy DNS add the `www` CNAME → `and522wq.up.railway.app` plus its TXT.
3. In GoDaddy → **Domain Settings → Forwarding** forward `fancyfawn.in` → `https://www.fancyfawn.in` (301, permanent).
4. Remove the apex `fancyfawn.in` domain from Railway if you no longer want to verify it:
   `railway domain delete fancyfawn.in --service storefront --yes`
   (Cloudflare Option A avoids this workaround.)

### CORS

The API already allowlists all of these origins:

```
https://pos-production-638f52ac.up.railway.app
https://storefront-production-6e22c59b.up.railway.app
https://app.fancyfawn.in
https://fancyfawn.in
https://www.fancyfawn.in
```

If you add more domains, update and redeploy the API:

```bash
railway variable set CORS_ORIGINS="https://a.example,https://b.example" --service shopkid-api
```

> The frontends still call the API at
> `https://shopkid-api-production.up.railway.app/api/v1` (baked via `VITE_API_URL`),
> so no frontend rebuild is needed for the domain change.

---

## 6. Adding the Seller app later

The `seller` app is not deployed yet. When ready, replicate the static service:

```bash
railway add --service seller --repo Suinoli/kidshop --branch main --json
railway environment edit \
  --service-config seller build.builder RAILPACK \
  --service-config seller build.buildCommand "npx nx build seller --configuration=production" \
  --service-config seller deploy.startCommand "node scripts/railway/static-server.mjs dist/apps/seller" \
  --service-config seller deploy.healthcheckPath "/healthz" \
  --service-config seller source.checkSuites true \
  --service-config seller build.watchPatterns '["apps/seller/**","libs/shared/**","package.json","package-lock.json","nx.json","tsconfig.base.json","scripts/railway/**"]'
railway variable set VITE_API_URL=https://shopkid-api-production.up.railway.app/api/v1 --service seller
railway variable set NX_DAEMON=false --service seller
railway variable set RAILPACK_NODE_VERSION=20 --service seller
railway variable set RAILPACK_NODE_NPM_INSTALL="npm ci --include=dev" --service seller
railway domain --service seller --json
# then append the new seller URL to shopkid-api CORS_ORIGINS and redeploy it
```

---

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| POS shows "Cannot reach the API" | Check `VITE_API_URL` on the `pos` service and redeploy it (value is baked at build time). |
| Browser CORS error | Confirm both frontend origins are in `shopkid-api` `CORS_ORIGINS` (scheme + host, no trailing slash) and redeploy the API. |
| API 500 on startup | Check `railway logs --service shopkid-api --build` / runtime logs; confirm `DATABASE_URL` reference and `apps/api` root directory. |
| API healthy but product lists empty | Run `npm run railway:seed`. |
| Storefront deep link 404s on refresh | Ensure the service uses `node scripts/railway/static-server.mjs dist/apps/storefront` (SPA fallback). |
| Build waiting / not deploying | CI checks must pass (`source.checkSuites=true`). Check GitHub Actions and `railway deployment list --service <svc> --json`. |
| Build fails after memory pressure | Nx build runs at repo root. Retry `npm run railway:deploy -- <svc>`; consider adding `NX_DAEMON=false` (already set). |
| Need to redeploy quickly | `npm run railway:deploy -- <api\|pos\|storefront>` (uses `railway redeploy --from-source`). |

Useful inspection commands:
```bash
npm run railway:status
npm run railway:logs -- api --build
railway variables --service shopkid-api
railway deployment list --service pos --limit 5 --json
```
