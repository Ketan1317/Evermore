# Evermore

Evermore is a coding platform for problem solving, real-time 1v1 matches, and collaborative workspaces.

For manual production setup on Vercel, Render, Aiven, Atlas, Upstash, and a dedicated Piston VM, follow the [deployment guide](DEPLOYMENT_GUIDE.md).

## Local development

Use Node.js 24, npm, and Docker Compose. Copy the root `.env.example` to `.env` and set a local PostgreSQL password.

```sh
docker compose up -d postgres mongo redis
```

Copy `backend/.env.example` to `backend/.env`. Set the same password in `DATABASE_URL`, URL-encoded if needed. Generate two separate JWT secrets and copy them into the backend environment file.

```sh
node -e "for (let i = 0; i < 2; i++) console.log(require('node:crypto').randomBytes(48).toString('hex'))"
cd backend
npm ci
npm run generate
npm run migrate
npm run seed
npm run dev
```

In a second terminal:

```sh
cd frontend
npm ci
npm run dev
```

Open [the local frontend](http://localhost:5173). The backend defaults to `http://localhost:3000`. Use `localhost` on both to share the session site. For a different API origin, copy the frontend environment example to `frontend/.env.local` and set `VITE_API_URL`.

### Run code locally

```sh
docker compose --profile runner up -d piston
```

Use the runtime package list in the [deployment guide](DEPLOYMENT_GUIDE.md#piston-on-a-dedicated-vm) to provision Piston through its loopback management endpoint. On Windows, set `PISTON_PACKAGES_VOLUME=piston_packages` before installing into a new Docker-managed volume. An existing bind-mounted setup can keep its current location. From `backend`, run `npm run check:runner` to check execution in all supported languages.

### Verification

Run `npm run build` and `npm test` from `backend`, and `npm run lint` and `npm run build` from `frontend`. The authenticated integration suite requires disposable loopback PostgreSQL and MongoDB databases named `evermore_test`, an isolated Redis instance, and `EVERMORE_INTEGRATION=1`. Apply migrations to the test database before running it. Its default judge is a deterministic fixture.

### Application services

- PostgreSQL stores accounts, sessions, problems, submissions, battles, ratings, and coin transactions. Migrations preserve legacy records.
- MongoDB stores rooms, snapshots, chat, and whiteboards. Redis backs judging, quotas, execution leases, and real-time state.
- Piston runs submitted code outside the application process. Gemini is optional in Practice and Workspaces and is disabled during active matches.
- Sign in with email and password or configured Google and GitHub providers. Connect a provider from Profile. Evermore does not deliver account emails.

To grant problem authoring access in a database you administer, run `npm run role -- <username> SETTER` from `backend`.
