# Deployment

**Status: not deployed.** The steps below have not been tried on a host. A clean install, build and production start were tested locally.

You need a hosted MySQL 8 database, and Node.js 22.13 or newer on the server.

## Option 1: one service on Render

The backend serves the built frontend, so there is one address and no CORS setup.

1. Push this repository to GitHub.
2. Create a MySQL database with any provider, and note its host, user, password and name.
3. In Render, create a Blueprint from the repository. It reads `render.yaml`.
4. Enter the `DB_` values when asked. Render generates `JWT_SECRET`.
5. Open `/api/health`. It should return `{"status":"ok","database":"mysql","connected":true}`. A 503 means the database settings are wrong or the database is down.

Never use `localhost` as the API address in production. Set `DB_SSL` to `false` only if your database does not support TLS.

For a short demo without MySQL, set `DB_DRIVER` to `sqlite`. Data is lost whenever the service restarts.

## Option 2: frontend on Vercel, backend on Render

1. Deploy the backend as above.
2. In Vercel, import the repository and set the root directory to `RTRP -F`. `vercel.json` handles page addresses.
3. Set `VITE_API_BASE_URL` to `https://your-backend-address/api`.
4. On the backend, set `FRONTEND_URL` to your Vercel address.

## Settings

| Variable | Needed | Notes |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` |
| `JWT_SECRET` | Yes | The server will not start without it |
| `DB_DRIVER` | Yes | `mysql` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL` | Yes | From your provider |
| `DEMO_MODE` | No | `true` shows demo accounts and lets anyone reset them |
| `DB_SSL_CA` | Some providers | Path to the provider's CA file |
| `FRONTEND_URL` | Option 2 only | Your frontend address. Put further addresses in `CORS_ORIGIN`, separated by commas |

## After deploying

1. Sign up as a student in the live workspace.
2. Run the demo story once, then reset the demo.
3. For a live admin, run `npm --prefix "RTRP -B" run create-admin`.
