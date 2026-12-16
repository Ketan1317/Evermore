<p align="center">
  <img src="frontend/public/logo-mark.png" alt="" width="72" />
</p>

<h1 align="center">Evermore</h1>

<p align="center">A coding platform for solo practice, live 1v1 matches, and shared coding workspaces.</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="DEPLOYMENT_GUIDE.md">Deployment guide</a> ·
  <a href="LICENSE">MIT License</a>
</p>

## Features

| | |
| --- | --- |
| **Practice** | Browse problems, write solutions in Monaco, run examples or custom input, and submit against hidden test cases. Review verdicts, execution time, memory usage, and submission history. |
| **Arena** | Match with another player or invite a friend to a timed 1v1. Both players solve the same problem, with results settled by the judge. |
| **Workspaces** | Create or join a room to edit code together, chat, and sketch on a shared whiteboard. Run code from the shared editor. |

Evermore supports JavaScript, TypeScript, Python, Java, C, C++, and Go. Sign in with a password or a configured Google or GitHub account. When Gemini is configured, the coding assistant is available in Practice and Workspaces and disabled during active matches.

## Architecture

```mermaid
flowchart LR
    Web["React · Vite · Monaco"] -->|"REST and Socket.IO"| API["Express API"]
    API -->|"Accounts, problems, submissions, and battles"| PG["PostgreSQL · Prisma"]
    API -->|"Rooms, chat, and snapshots"| Mongo["MongoDB"]
    API <-->|"Queues and pub/sub"| Redis["Redis"]
    Redis --> Worker["BullMQ worker"]
    Worker -->|"Submission execution"| Judge["Judge0 CE"]
    API -->|"Interactive runs"| Judge
    Worker -->|"Verdicts"| PG
```

| Directory | Contents |
| --- | --- |
| [`frontend/`](frontend/) | React app, Monaco editor, and Yjs collaboration client |
| [`backend/`](backend/) | API, authentication, WebSockets, judging worker, and Prisma migrations |
| [`backend/data/`](backend/data/) | Seed problem catalog |

## Deployment

The production setup uses Vercel for the frontend, Render for the Dockerized API and worker, Aiven for PostgreSQL, MongoDB Atlas, Upstash for Redis, and the direct Judge0 CE API.

1. Configure the data services and set Render's environment using [`backend/.env.example`](backend/.env.example).
2. Deploy the backend with `npm run migrate` as Render's pre-deploy command. For an empty catalog, run `npm run seed` once from Render Shell.
3. Deploy `frontend/` on Vercel using the Vite preset. Set the public API origin in `VITE_API_URL`. See [`frontend/.env.example`](frontend/.env.example) for frontend settings.

The [manual deployment guide](DEPLOYMENT_GUIDE.md) covers custom domains, OAuth callback URLs, whiteboard licensing, and the exact dashboard settings.

## Build the production images

Run these from the repository root with Docker. Substitute your production API origin in the frontend build argument.

```sh
docker build -t evermore-api ./backend
docker build --build-arg VITE_API_URL=https://evermore-m6dl.onrender.com -t evermore-web ./frontend
```

The backend image runs Node.js as a non-root user and listens on `PORT` (10000 by default). Render runs `npm run migrate` before starting the image. The frontend image serves the production bundle through Nginx on port 8080. Vercel builds the same bundle directly with `npm run build`.

## Verification

| Check | Where to run it |
| --- | --- |
| `npm run generate && npm run build && npm test` | `backend/`, after `npm ci` |
| `npm run lint && npm run build` | `frontend/`, after `npm ci` and setting `VITE_API_URL` |
| `GET /ready` and `GET /ready/runner` | Deployed API, to check the data services and Judge0 |
| `npm run check:runner` | Render Shell, to exercise all seven configured languages |

## License

Evermore's original code is licensed under the [MIT License](LICENSE). Third-party software and problem material retain their respective terms.
