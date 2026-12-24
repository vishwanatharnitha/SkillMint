# Deployment

**Status: deployed on Vercel** at https://skillmint.vercel.app, with TiDB Cloud Starter in Singapore (`ap-southeast-1`). Option 2 (Render) has not been tried.

You need a hosted MySQL 8 database, and Node.js 22.13 or newer on the server.

## Option 1: one project on Vercel

`vercel.json` defines two services in one project, on one domain. Services are a Vercel beta, available on every plan.

| Service | Folder | Public path |
| --- | --- | --- |
| `backend` | `SkillMint-Backend` (Express) | `/api/` and everything under it |
| `frontend` | `SkillMint-Frontend` (React, Vite) | Everything else |

There are no bindings, because the frontend runs in the visitor's browser and calls `/api` on the same address. `legacy/skillswap` is not a service and is left out of the upload.

1. Create a hosted MySQL 8 database. TiDB Cloud Starter is MySQL-compatible and has a free plan without a card. Its Vercel integration fills in the `TIDB_` variables, which the app reads, so no `DB_` values are needed.
2. In Vercel, import the repository. Keep the root directory as the repository root.
3. Before deploying, add `JWT_SECRET` (as a Secret), `DB_DRIVER=mysql` and, for the demo accounts, `DEMO_MODE=true`. With TiDB, install its Vercel integration for the project: it adds `TIDB_HOST`, `TIDB_PORT`, `TIDB_USER`, `TIDB_PASSWORD` and `TIDB_DATABASE`, and the app turns on TLS by itself. `NODE_ENV` and `FRONTEND_URL` are not needed.
4. Create the database in Singapore, or change `regions` in `vercel.json` to the region closest to it. A distant database makes every page slow.
5. Deploy, then open `/api/health`. It should return `{"status":"ok","database":"mysql","connected":true}`.

How it differs from a normal server:

- `SkillMint-Backend/index.js` is the entry. The first request creates missing tables, and later starts skip that step. The very first one can take a while.
- Each copy of the app uses up to 4 database connections. Change this with `DB_POOL_SIZE`.
- Request limits are counted per copy of the app, so they are looser than on one server. A public release should move them to a shared store.
- The optional demo during a database outage is temporary and can differ between copies of the app.

## Option 2: one service on Render

The backend serves the built frontend, so there is one address and no CORS setup.

1. Push this repository to GitHub.
2. Create a MySQL database with any provider, and note its host, user, password and name.
3. In Render, create a Blueprint from the repository. It reads `render.yaml`.
4. Enter the `DB_` values when asked. Render generates `JWT_SECRET`.
5. Open `/api/health`. It should return `{"status":"ok","database":"mysql","connected":true}`. A 503 means the database settings are wrong or the database is down.

Never use `localhost` as the API address in production. Set `DB_SSL` to `false` only if your database does not support TLS.

For a short demo without MySQL, set `DB_DRIVER` to `sqlite`. Data is lost whenever the service restarts.

## Settings

| Variable | Needed | Notes |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` |
| `JWT_SECRET` | Yes | The server will not start without it |
| `DB_DRIVER` | Yes | `mysql` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL` | Yes | From your provider |
| `DEMO_MODE` | No | `true` shows demo accounts and lets anyone reset them |
| `DB_SSL_CA` | Some providers | The provider's CA certificate: paste its text, or give a file path |
| `DB_POOL_SIZE` | No | Most database connections per copy of the app |
| `FRONTEND_URL` | No | Only if the frontend is on another address. Put further addresses in `CORS_ORIGIN`, separated by commas |

## After deploying

1. Sign up as a student in the live workspace.
2. Run the demo story once, then reset the demo.
3. For a live admin, run `npm --prefix "SkillMint-Backend" run create-admin`.
