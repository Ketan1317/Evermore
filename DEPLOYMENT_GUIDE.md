# Deploy Evermore manually

Use Vercel's Vite preset for the React frontend and a paid Render Docker Web Service for the API and BullMQ worker. The backend connects to Aiven PostgreSQL, MongoDB Atlas, Upstash Redis, and the direct Judge0 CE API. Substitute your own hostnames throughout.

| Hostname | Purpose |
| --- | --- |
| `app.example.com` | Vercel frontend |
| `api.example.com` | Render API and Socket.IO |

The frontend and API must be HTTPS siblings under the same registrable domain. Evermore uses host-only `Secure`, `HttpOnly`, `SameSite=Lax` cookies issued by the API. Browsers can make CORS requests from an allowlisted `vercel.app` URL to the Render API, but the `vercel.app` and `onrender.com` hostnames do not share a site for session cookies. [Browser rules for credentialed requests](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch#including_credentials)

## Deployment order

1. Create the Aiven PostgreSQL database and download its project CA. Keep your existing Atlas and Upstash connection strings.
2. Create the Render Docker Web Service and add its outbound addresses to the Aiven and Atlas allowlists. Add the existing connection strings, Aiven URLs, CA, application secrets, and production origins on Render.
3. Connect the API custom domain. Register OAuth callbacks if using Google or GitHub. Deploy Render with the pre-deploy migration command.
4. Create the Vercel project, set `VITE_API_URL`, and connect the app custom domain. Deploy the frontend.
5. For an empty catalog, seed it once from Render Shell. Verify the API, runner, and browser flows.

## Aiven PostgreSQL

**Aiven Console.** Create a PostgreSQL service on a supported major version such as PostgreSQL 17. Create a database named `evermore` and download the project CA from the connection details. Copy the direct service hostname and port for the runtime and migration URLs. Evermore pools database connections in Node.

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

In **Render → Environment → Secret Files**, upload the CA as `aiven-ca.pem`. Supply two connection URLs for the same database and role. URL-encode the password before inserting it. Node verifies Aiven's hostname using the CA, and the Prisma migration URL specifies the CA separately. Render mounts the file at `/etc/secrets/aiven-ca.pem`. [Render Docker secrets](https://render.com/docs/docker-secrets) · [Prisma PostgreSQL TLS parameters](https://www.prisma.io/docs/orm/overview/databases/postgresql)

```text
DATABASE_URL=postgresql://evermore_app:ENCODED_PASSWORD@YOUR_AIVEN_HOST:YOUR_AIVEN_PORT/evermore?sslmode=verify-full
NODE_EXTRA_CA_CERTS=/etc/secrets/aiven-ca.pem
MIGRATION_DATABASE_URL=postgresql://evermore_app:ENCODED_PASSWORD@YOUR_AIVEN_HOST:YOUR_AIVEN_PORT/evermore?sslmode=require&sslaccept=strict&sslcert=/etc/secrets/aiven-ca.pem
```

Render's pre-deploy command is `npm run migrate`. It runs `prisma migrate deploy` using `MIGRATION_DATABASE_URL` before the API starts. Back up an existing database before deploying a revision with migrations.

## MongoDB Atlas

**Atlas dashboard.** Reuse your existing `MONGODB_URI` on Render. Under **Database Access**, confirm the database user has `readWrite` on the database already in the URI. Under **Network Access**, add the Render outbound CIDRs. Use the SRV URI with TLS and hostname verification. [Atlas driver connection](https://www.mongodb.com/docs/atlas/driver-connection/)

```text
MONGODB_URI=mongodb+srv://evermore_app:ENCODED_PASSWORD@YOUR_CLUSTER.mongodb.net/evermore?retryWrites=true&w=majority
```

## Upstash Redis

**Upstash Console.** Reuse your existing `REDIS_URL` on Render. Use the `rediss://` TCP connection string shown in Upstash for BullMQ, pub/sub, locks, and quotas. Disable eviction so application keys are retained within the provisioned capacity. [Upstash BullMQ setup and billing](https://upstash.com/docs/redis/integrations/bullmq)

```text
REDIS_URL=rediss://default:ENCODED_PASSWORD@YOUR_ENDPOINT.upstash.io:6379
```

## Hosted Judge0

1. **Render dashboard → Environment.** Set `JUDGE0_API_URL=https://ce.judge0.com`. Leave `JUDGE0_AUTH_TOKEN` unset. For another Judge0 CE instance that requires authentication, change the URL and set its token as a Render secret. Evermore sends that secret in the native `X-Auth-Token` header. Apply the same settings to any separate Render worker service. Keep the token out of Vercel, Git, and client-side variables. [Judge0 CE authentication](https://ce.judge0.com/#authentication)
2. **Render Shell.** After deployment, run `npm run check:runner` from the backend working directory. It checks language availability, execution, and compilation and time-limit verdicts. The supported IDs from `GET /languages` are JavaScript 97, TypeScript 94, Python 92, Java 91, C++ 54, C 50, and Go 95. [Judge0 CE language inventory](https://ce.judge0.com/languages)

Evermore creates each execution with `wait=false` and polls its token. Judge0 receives source code and test input, including hidden-case input. Evermore keeps the tokens and expected outputs on the backend and requests that sandbox networking be disabled. Review the provider's retention and availability before sending production inputs. Check `/ready/runner` for runner availability and Render logs when investigating failures. The API caches the runner readiness check for 30 seconds. [Judge0 CE submissions API](https://ce.judge0.com/)

## Render API

**Render dashboard → New → Web Service.** Connect the repository and select the branch you plan to deploy. Set **Auto-Deploy** to **Off** for subsequent manual releases. Use one paid, always-on instance initially. Evermore starts the judge worker inside the API process in this configuration.

| Setting | Value |
| --- | --- |
| Root Directory | `backend` |
| Language / Runtime | `Docker` |
| Dockerfile Path | `./Dockerfile`, relative to `backend` |
| Docker Build Context Directory | `.`, relative to `backend` |
| Pre-Deploy Command | `npm run migrate` |
| Docker Command | Leave blank to use the Dockerfile's `CMD`, `node --import tsx src/server.ts` |
| Health Check Path | `/ready` |
| Auto-Deploy | `Off` |
| Instances | `1` initially |

Render builds the Dockerfile, which installs from the lockfile, generates Prisma Client, and type-checks the backend. The runtime image includes the Prisma CLI for pre-deploy migrations. Render injects `PORT`. The image binds to `0.0.0.0` and defaults to port 10000. Add runtime variables under **Environment** using [backend/.env.example](backend/.env.example). Keep actual credentials in Render. [Docker on Render](https://render.com/docs/docker) · [Render root-relative settings](https://render.com/docs/monorepo-support#root-relative-settings) · [Render pre-deploy commands](https://render.com/docs/deploys)

| Variables | Values |
| --- | --- |
| `NODE_ENV`, `HOST` | `production`, `0.0.0.0` (set by the image) |
| `PORT` | Render-provided |
| `TRUST_PROXY_HOPS`, `START_WORKER` | `1` for direct Render ingress, `true` |
| `FRONTEND_URL`, `BACKEND_URL` | `https://app.example.com`, `https://api.example.com` |
| `FRONTEND_ALLOWED_ORIGINS` | Optional comma-separated list of exact, trusted HTTPS frontend origins. Keep the canonical frontend in `FRONTEND_URL`. |
| `DATABASE_URL`, `MIGRATION_DATABASE_URL`, `NODE_EXTRA_CA_CERTS` | The values from the Aiven section |
| `MONGODB_URI`, `REDIS_URL` | Atlas SRV URI and Upstash TLS Redis URI |
| `JUDGE0_API_URL` | `https://ce.judge0.com` |
| `JUDGE0_AUTH_TOKEN` | Unset for the public endpoint. Set only for an instance that requires `X-Auth-Token`. |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Two independent random values, each at least 32 characters |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth pair, or leave both empty |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub OAuth pair, or leave both empty |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini API key and optional model override |

**Local workstation.** Generate the two JWT secrets. Copy each result into its Render secret field.

```sh
node -e "for (let i = 0; i < 2; i++) console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

On the Render service, use **Settings → Custom Domains** to add `api.example.com`. Add the exact DNS target Render provides, then wait for verification and TLS. Use the exact frontend origin for CORS and socket handshakes. Production Socket.IO uses WebSockets directly on Render, so there is no Vercel WebSocket proxy or long-polling affinity to configure. [Render custom domains](https://render.com/docs/custom-domains) · [Render WebSockets](https://render.com/docs/websocket)

When the environment and allowlists are ready, use **Manual Deploy** to deploy the chosen commit. Watch the pre-deploy log for the Prisma outcome, then check `https://api.example.com/ready`. [Render manual deploys](https://render.com/docs/deploys)

For the Evermore deployment, set `FRONTEND_URL=https://evermore.ketangoyal.tech` and `FRONTEND_ALLOWED_ORIGINS=https://evermore-indol.vercel.app` on Render to allow requests from both origins. To enable production browser sign-in, point the frontend domain at Vercel and attach an API domain under `ketangoyal.tech` to Render. For example, after configuring `evermore-api.ketangoyal.tech`, set `BACKEND_URL` on Render and `VITE_API_URL` on Vercel to `https://evermore-api.ketangoyal.tech`. Use that API origin in both provider callback URLs. Once both custom domains resolve, you can redirect the default Vercel domain to the custom frontend in **Vercel → Settings → Domains**. [Vercel domain setup](https://vercel.com/docs/domains/working-with-domains/add-a-domain) · [Render custom domains](https://render.com/docs/custom-domains)

If the container exits, check the last `[startup]` line for the failed service or configuration. Render must provide both independent JWT secrets and mount the Aiven CA. Judge0 availability is reported separately from API startup.

For an empty database, seed the catalog once after a successful deployment. **Render dashboard → Shell**, from the backend service working directory:

```sh
npm run seed
```

The seed only adds missing fixtures. Skip it when a production catalog is already populated.

## Vercel frontend

**Vercel dashboard → Add New → Project.** Import the same repository and choose **Vite**. The settings below build the static application on Vercel. The [frontend Dockerfile](frontend/Dockerfile) is available for other container hosts. [frontend/vercel.json](frontend/vercel.json) supplies the SPA fallback for direct links and refreshes. [Vercel Vite configuration](https://vercel.com/docs/frameworks/frontend/vite)

| Setting | Value |
| --- | --- |
| Root Directory | `frontend` |
| Framework Preset | `Vite` |
| Node.js Version | `24.x` |
| Install Command | `npm ci --include=dev` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Production environment variable | `VITE_API_URL=https://api.example.com` |
| Production whiteboard license | `VITE_TLDRAW_LICENSE_KEY`, a tldraw SDK key for the app domain |

In **Settings → Domains**, add `app.example.com`, set the DNS record Vercel displays, and wait for HTTPS. Vercel's build embeds `VITE_API_URL` in browser code, so rebuild after changing it. Keep Preview deployments isolated from the production API unless you deliberately configure a separate staging app and backend. [Vercel domains](https://vercel.com/docs/domains/working-with-domains/add-a-domain) · [Vercel environments](https://vercel.com/docs/environment-variables)

The tldraw SDK requires a license key for the production whiteboard. Set a key issued for your frontend domain in Vercel and rebuild. For the frontend Docker build, provide it with `--build-arg VITE_TLDRAW_LICENSE_KEY=YOUR_KEY`. The SDK validates this public key in the browser. [tldraw license keys](https://tldraw.dev/sdk-features/license-key)

Select **Deploy** for the initial import. For a later manual release, use **Deployments → Create Deployment** and select the production branch and intended commit. [Vercel manual deployments](https://vercel.com/docs/git)

## Google and GitHub OAuth

1. **Google Cloud → Google Auth Platform.** Configure **Branding** and **Audience**. For an external app in testing mode, add your testers under **Audience**. Under **Clients**, create a **Web application** and add `https://api.example.com/api/auth/google/callback` under **Authorized redirect URIs**. Copy the client ID and secret to Render as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. [Google web server OAuth setup](https://developers.google.com/identity/protocols/oauth2/web-server)
2. **GitHub → Settings → Developer settings → OAuth Apps.** Register a new OAuth app. Set **Homepage URL** to `https://app.example.com` and **Authorization callback URL** to `https://api.example.com/api/auth/github/callback`. Generate a client secret and store the client ID and secret on Render as `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. [GitHub OAuth app setup](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)
3. **Render and Vercel.** On Render, set `FRONTEND_URL=https://app.example.com` and `BACKEND_URL=https://api.example.com`, then redeploy the backend. Set `VITE_API_URL=https://api.example.com` on Vercel. Keep OAuth credentials on Render. Replace the example origins with your HTTPS sibling domains and use the same API origin in both callback URLs.
4. Open the production Sign In and Sign Up pages and complete each provider's flow with a test account. To connect a provider to an existing account, sign in with your usual method and use **Profile → Connected sign-in providers**. Evermore requires an authenticated session to link accounts that use the same email.

For the local preview, use `FRONTEND_URL=http://localhost:5174` and `BACKEND_URL=http://localhost:3001` in the local API environment, and `VITE_API_URL=http://localhost:3001` in the Vite process. Add `http://localhost:3001/api/auth/google/callback` and `http://localhost:3001/api/auth/github/callback` to their respective OAuth clients. Use the local clients' credential pairs in the local API. Keep `localhost` consistent across both URLs so the browser can send session cookies.

## AI

**Google AI Studio.** Create a Gemini API key in a project with production quota and add it as `GEMINI_API_KEY` on Render. The default model is `gemini-3.5-flash-lite`. Change `GEMINI_MODEL` only if the replacement is available to the same project. AI is available in Practice and Workspaces and is blocked during active 1v1 matches. [Gemini API keys](https://ai.google.dev/gemini-api/docs/api-key) · [Gemini model lifecycle](https://ai.google.dev/gemini-api/docs/deprecations)

## Verify the deployment

1. **Local workstation.** From `backend`, set the API origin for the staging check. Set the OAuth list only for providers that should be enabled, then run the smoke check. It verifies the API, data services, runner inventory, authorization, and OAuth redirect settings.
   
   ```powershell
   $env:EVERMORE_STAGE_API_URL = "https://api.example.com"
   $env:EVERMORE_EXPECT_OAUTH = "google,github"
   npm run check:staging
   ```

2. **Render Shell.** From the backend working directory, run `npm run check:runner` to exercise all seven runtimes over the Render process's direct Judge0 connection.
3. **Browser.** On `https://app.example.com`, verify password signup, sign-in, refresh, and logout. Complete enabled OAuth sign-ins with test accounts. Check a direct sign-in link and a protected page after a hard refresh.
4. **Browser.** Open two private browser contexts. Run examples and submit a practice solution. Match two accounts in the Arena and verify the result. Join one shared workspace with both accounts and check editor sync, chat, and the whiteboard. Try the assistant in Practice or a workspace and confirm it is blocked mid-match.
5. **Before inviting users.** Verify backups and a restore on disposable databases. Confirm alerts for Render health failures and Judge0 quota usage. Review the hosted sandbox's isolation controls and retention terms for your subscription.

Before releasing a new commit, review migrations, back up state, then deploy Render and Vercel manually. Keep each environment's database, Redis namespace, OAuth apps, and secrets separate.
