# Evermore

Evermore is a coding platform for problem solving, real-time 1v1 matches, and collaborative workspaces.

Deploy the API and its BullMQ worker as a Docker web service on Render. Deploy the React frontend as a Vite project on Vercel. The API uses Aiven PostgreSQL, MongoDB Atlas, Upstash Redis over TLS, and the direct Judge0 CE API.

Follow the [manual deployment guide](DEPLOYMENT_GUIDE.md) for database setup, migrations, exact dashboard settings, custom domains, and OAuth callbacks. Set the backend variables from [backend/.env.example](backend/.env.example) in Render. Set the public `VITE_API_URL` from [frontend/.env.example](frontend/.env.example) in Vercel.

## Build the production images

Run these from the repository root with Docker. Substitute your production API origin in the frontend build argument.

```sh
docker build -t evermore-api ./backend
docker build --build-arg VITE_API_URL=https://api.example.com -t evermore-web ./frontend
```

The backend image runs Node.js as a non-root user and listens on `PORT` (10000 by default). Render runs `npm run migrate` before starting the image. The frontend image serves the production bundle through Nginx on port 8080. Vercel builds the same bundle directly with `npm run build`.

## Check a deployment

Check `/ready` for database and Redis connectivity and `/ready/runner` for Judge0 language availability. Run `npm run check:runner` in Render Shell to exercise the seven configured languages. Use `npm run seed` only to populate a new catalog.

## License

Evermore's original code is licensed under the [MIT License](LICENSE). Third-party software and problem material retain their respective terms.
