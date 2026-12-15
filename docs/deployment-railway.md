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
