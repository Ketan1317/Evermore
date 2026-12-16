# Deploy Evermore manually

Use Vercel for the React frontend, a paid Render Web Service for the API and judge worker, Aiven for PostgreSQL, Atlas for MongoDB, Upstash for Redis, and a dedicated Linux VM for Piston. Set up one production domain with these three hostnames, substituting your own domain throughout.

| Hostname | Purpose |
| --- | --- |
| `app.example.com` | Vercel frontend |
| `api.example.com` | Render API and Socket.IO |
| `runner.example.com` | HTTPS gateway on the Piston VM |

The frontend and API must be HTTPS siblings under the same registrable domain. Evermore uses host-only `Secure`, `HttpOnly`, `SameSite=Lax` cookies issued by the API. The default `vercel.app` and `onrender.com` hostnames do not share a site and cannot serve as the production sign-in pair. Use the Vercel and Render default hostnames for checks that do not need session cookies.

## Deployment order

1. Choose a Render region and provision Aiven, Atlas, and Upstash near it. Create the Linux runner VM and its DNS record.
2. Provision the Piston runtimes on the VM. Create the Render Web Service and collect its outbound addresses. Add those addresses to Aiven and Atlas before deploying successfully.
3. Configure Render secrets and the API custom domain. Run migrations through Render's pre-deploy command, then start the API.
4. Create the Vercel project and point the app custom domain to it. Add OAuth callbacks and set provider credentials on Render. Deploy the frontend.
5. Seed a new database once, then run the verification checks.

## Aiven PostgreSQL

**Aiven Console.** Create a PostgreSQL service. Use a supported major version such as PostgreSQL 17, which the local stack uses. On the service page, create a database named `evermore`. Download the project CA from the connection details. Copy the direct service hostname and port. Use a direct connection for both application and migrations, since Evermore already pools connections in Node.

In the Aiven IP filter, add Render's outbound CIDRs and a temporary entry for your workstation if you need an admin session. Find the Render CIDRs under **Connect → Outbound** on the web service. Apply the allowlist before initial deployment, or manually redeploy after adding it. Remove the temporary workstation entry after setup if you no longer need it. [Render outbound addresses](https://render.com/docs/outbound-ip-addresses) · [Aiven PostgreSQL connection details](https://aiven.io/docs/products/postgresql/howto/list-code-samples) · [Aiven CA certificates](https://aiven.io/docs/platform/concepts/tls-ssl-certificates)

**Local workstation.** Connect with `psql` as the Aiven administrative user. This PowerShell example assumes `aiven-ca.pem` is in the current directory. Enter the admin password at the prompt.

```powershell
$env:PGSSLMODE = "verify-full"
$env:PGSSLROOTCERT = (Resolve-Path .\aiven-ca.pem).Path
psql -h YOUR_AIVEN_HOST -p YOUR_AIVEN_PORT -U avnadmin -d evermore -W
```

**Inside psql.** Create the application role on a new installation. The password prompt sets its password without exposing it in shell history. Use a separate secret from the admin password.

```sql
CREATE ROLE evermore_app LOGIN;
\password evermore_app
GRANT CONNECT ON DATABASE evermore TO evermore_app;
GRANT USAGE, CREATE ON SCHEMA public TO evermore_app;
\q
```

On a fresh database, this role owns the objects it creates via Prisma. If you restore an existing database, review ownership and migration history before changing roles. Take a backup before migrating an existing database. Do not reset or rebaseline a database just to make a migration pass.

Upload the CA on Render as secret file `aiven-ca.pem`. Supply two connection URLs for the same database and role. URL-encode the password before inserting it. At runtime, Node verifies the hostname using the Aiven CA. Prisma uses its own TLS settings for the schema migration command. The Render paths below assume the secret file location `/etc/secrets/aiven-ca.pem`. [Render secret files](https://render.com/docs/configure-environment-variables) · [Prisma PostgreSQL TLS parameters](https://www.prisma.io/docs/orm/overview/databases/postgresql)

```text
DATABASE_URL=postgresql://evermore_app:ENCODED_PASSWORD@YOUR_AIVEN_HOST:YOUR_AIVEN_PORT/evermore?sslmode=verify-full
NODE_EXTRA_CA_CERTS=/etc/secrets/aiven-ca.pem
MIGRATION_DATABASE_URL=postgresql://evermore_app:ENCODED_PASSWORD@YOUR_AIVEN_HOST:YOUR_AIVEN_PORT/evermore?sslmode=require&sslaccept=strict&sslcert=/etc/secrets/aiven-ca.pem
```

Render's pre-deploy command is `npm run migrate`, which runs `prisma migrate deploy`. If an operator needs to run it from a workstation instead, use the same direct database URL and set `sslcert` to the URL-encoded absolute path of the downloaded CA on that workstation. Run `npm ci --include=dev` followed by `npm run migrate` from `backend`. Clear the copied database variables from the terminal when finished.

## MongoDB Atlas

**Atlas dashboard.** Create a cluster and add a database user under **Database Access** with `readWrite` on database `evermore`. Under **Network Access**, add the Render outbound CIDRs. Under **Connect → Drivers**, select Node.js and copy the SRV URI. Fill in the URL-encoded password and include `/evermore` before the query parameters. Evermore opens collections and indexes on first use. [Atlas driver connection](https://www.mongodb.com/docs/atlas/driver-connection/)

```text
MONGODB_URI=mongodb+srv://evermore_app:ENCODED_PASSWORD@YOUR_CLUSTER.mongodb.net/evermore?retryWrites=true&w=majority
```

## Upstash Redis

**Upstash Console.** Create a dedicated Redis database. Choose a primary region close to Render and use the TLS Redis endpoint, database password, and port shown under connection details. Disable eviction so queue, collaboration, and session-related keys are retained within the provisioned capacity. Consider a fixed plan for the continuously active BullMQ worker. Evermore uses the Redis TCP connection for queues, pub/sub, locks, and quotas. [Upstash BullMQ setup and billing](https://upstash.com/docs/redis/integrations/bullmq)

```text
REDIS_URL=rediss://default:ENCODED_PASSWORD@YOUR_ENDPOINT.upstash.io:6379
```

## Piston on a dedicated VM

**VM dashboard.** Use a dedicated Linux VM with a current Docker Engine and Compose plugin. Point `runner.example.com` at its address. Allow inbound 80 and 443 for Caddy's HTTPS setup and renewals, restrict SSH to your administrator addresses, and leave port 2000 blocked externally. Keep database and application secrets off the runner VM. Piston runs in a privileged container for its sandbox and disables networking for submitted programs. [Piston self-hosting](https://github.com/engineer-man/piston#self-hosting) · [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https)

**Remote VM over SSH.** Copy the repository's `deploy/piston` folder to the VM, enter that folder, and create its local `.env`. The command writes a new token to the file. Use its value as the Render `PISTON_API_TOKEN` via your secret manager or another private channel. Reuse the same file on later updates unless you are rotating the token.

```bash
cd /path/to/evermore/deploy/piston
umask 077
printf 'PISTON_DOMAIN=%s\nPISTON_API_TOKEN=%s\n' \
  'runner.example.com' "$(openssl rand -hex 32)" > .env
docker compose up -d piston
```

Install the pinned runtime packages through Piston's management endpoint **on the VM**. Wait for the initial inventory command to return JSON before starting the installs. GCC supplies both C and C++.

```bash
curl --fail --retry 10 --retry-connrefused http://127.0.0.1:2000/api/v2/runtimes

for runtime in 'python 3.10.0' 'node 20.11.1' 'typescript 5.0.3' \
               'java 15.0.2' 'gcc 10.2.0' 'go 1.16.2'; do
  read -r language version <<< "$runtime"
  curl --fail-with-body --max-time 900 \
    --header 'Content-Type: application/json' \
    --data "$(printf '{"language":"%s","version":"%s"}' "$language" "$version")" \
    http://127.0.0.1:2000/api/v2/packages || break
done

curl --fail http://127.0.0.1:2000/api/v2/runtimes
docker compose up -d proxy
docker compose logs --tail=50 proxy
```

If a package request times out, check `docker compose logs piston` and the inventory before retrying only the missing package. Preserve the packages volume during updates. The public gateway requires the bearer token and exposes only the inventory and execute calls. Package installation stays on VM loopback. An unauthenticated HTTPS inventory request must return `404`. Do not put the runner URL or token in Vercel variables.

## Render API

**Render dashboard → New → Web Service.** Connect the repository and select the branch you plan to deploy. Set **Auto-Deploy** to **Off** for subsequent manual releases. Use one paid, always-on instance initially. Evermore starts the judge worker inside the API process in this configuration.

| Setting | Value |
| --- | --- |
| Root Directory | `backend` |
| Runtime | `Node` |
| Build Command | `npm ci --include=dev && npm run generate && npm run build` |
| Pre-Deploy Command | `npm run migrate` |
| Start Command | `npm start` |
| Health Check Path | `/ready` |
| Auto-Deploy | `Off` |
| Instances | `1` initially |

Render injects `PORT`. Let it set this value. Configure the runtime variables in **Environment**, with [backend/.env.production.example](backend/.env.production.example) as the reference. Do not upload that file with actual values to Git. Paid web services support pre-deploy commands. [Render Web Service settings](https://render.com/docs/web-services) · [Render deploy commands](https://render.com/docs/deploys) · [Render Node versions](https://render.com/docs/node-version)

| Variables | Values |
| --- | --- |
| `NODE_ENV`, `NODE_VERSION`, `HOST` | `production`, `24.22.1`, `0.0.0.0` |
| `TRUST_PROXY_HOPS`, `START_WORKER` | `1` for direct Render ingress, `true` |
| `FRONTEND_URL`, `BACKEND_URL` | `https://app.example.com`, `https://api.example.com` |
| `DATABASE_URL`, `MIGRATION_DATABASE_URL`, `NODE_EXTRA_CA_CERTS` | The values from the Aiven section |
| `MONGODB_URI`, `REDIS_URL` | Atlas SRV URI and Upstash TLS Redis URI |
| `PISTON_URL`, `PISTON_API_TOKEN` | `https://runner.example.com/api/v2/execute` and the VM token |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Two independent random values, each at least 32 characters |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth pair, or leave both empty |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub OAuth pair, or leave both empty |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini API key and optional model override |

**Local workstation.** Generate the two JWT secrets. Copy each result into its Render secret field.

```sh
node -e "for (let i = 0; i < 2; i++) console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

On the Render service, use **Settings → Custom Domains** to add `api.example.com`. Add the exact DNS target Render provides, then wait for verification and TLS. Use the exact frontend origin for CORS and socket handshakes. Production Socket.IO uses WebSockets directly on Render, so there is no Vercel WebSocket proxy or long-polling affinity to configure. [Render custom domains](https://render.com/docs/custom-domains) · [Render WebSockets](https://render.com/docs/websocket)

For an empty database, seed the catalog once after a successful deployment. **Render dashboard → Shell**, from the backend service working directory:

```sh
npm run seed
```

The seed only adds missing fixtures. Skip it when a production catalog is already populated.

## Vercel frontend

**Vercel dashboard → Add New → Project.** Import the same repository and choose **Vite**. Under **Build and Deployment**, use the settings below. The committed [frontend/vercel.json](frontend/vercel.json) provides the SPA fallback for routes such as `/signin` and `/practice/…`. [Vercel Vite configuration](https://vercel.com/docs/frameworks/frontend/vite) · [Vercel project configuration](https://vercel.com/docs/project-configuration/vercel-json)

| Setting | Value |
| --- | --- |
| Root Directory | `frontend` |
| Framework Preset | `Vite` |
| Node.js Version | `24.x` |
| Install Command | `npm ci --include=dev` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Production environment variable | `VITE_API_URL=https://api.example.com` |

In **Settings → Domains**, add `app.example.com`, set the DNS record Vercel displays, and wait for HTTPS. Vercel's build embeds `VITE_API_URL` in browser code, so rebuild after changing it. Keep Preview deployments isolated from the production API unless you deliberately configure a separate staging app and backend. [Vercel domains](https://vercel.com/docs/domains/working-with-domains/add-a-domain) · [Vercel environments](https://vercel.com/docs/environment-variables)

## OAuth and AI

- **Google Cloud console.** Configure the OAuth consent screen and create a **Web application** client. Add `https://api.example.com/api/auth/google/callback` as an authorized redirect URI. Add your test account if the consent screen is in testing mode. Put the client ID and secret in the Render Google fields. [Google OAuth setup](https://developers.google.com/identity/protocols/oauth2/web-server)
- **GitHub Settings → Developer settings → OAuth Apps.** Set the homepage to `https://app.example.com` and authorization callback to `https://api.example.com/api/auth/github/callback`. Generate a client secret and put the pair in Render. Use a separate OAuth app for development if you also need the localhost callback. [GitHub OAuth app setup](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)
- **Google AI Studio.** Create a Gemini API key in a project with production quota and add it as `GEMINI_API_KEY` on Render. The default model is `gemini-3.5-flash-lite`. Change `GEMINI_MODEL` only if the replacement is available to the same project. AI is available in Practice and Workspaces and is blocked during active 1v1 matches. [Gemini API keys](https://ai.google.dev/gemini-api/docs/api-key) · [Gemini model lifecycle](https://ai.google.dev/gemini-api/docs/deprecations)

After changing optional provider settings, manually redeploy Render. Existing password users should sign in first and link their OAuth provider under **Profile**. Account verification and password recovery mail are unavailable.

## Verify the deployment

1. **Local workstation.** From `backend`, set the API origin for the staging check. Set the OAuth list only for providers that should be enabled, then run the smoke check. It verifies the API, data services, runner inventory, authorization, and OAuth redirect settings.
   
   ```powershell
   $env:EVERMORE_STAGE_API_URL = "https://api.example.com"
   $env:EVERMORE_EXPECT_OAUTH = "google,github"
   npm run check:staging
   ```

2. **Render Shell.** From the backend working directory, run `npm run check:runner` to exercise all seven real runtimes with the Render process's authenticated connection to Piston.
3. **Browser.** On `https://app.example.com`, verify password signup, sign-in, refresh, and logout. Complete enabled OAuth sign-ins with test accounts. Check a direct sign-in link and a protected page after a hard refresh.
4. **Browser.** Open two private browser contexts. Run examples and submit a practice solution. Match two accounts in the Arena and verify the result. Join one shared workspace with both accounts and check editor sync, chat, and the whiteboard. Try the assistant in Practice or a workspace and confirm it is blocked mid-match.
5. **Before inviting users.** Verify backups and a restore on disposable databases, confirm alerts for Render health failures and provider quotas, and verify process, memory, and network isolation on the deployed VM. The staging smoke does not establish production network isolation or database recovery.

Before releasing a new commit, review migrations, back up state, then deploy Render and Vercel manually. Keep each environment's database, Redis namespace, OAuth apps, and secrets separate.
