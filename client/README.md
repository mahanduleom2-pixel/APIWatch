# APIWatch frontend

The APIWatch frontend is a React application built with Vite. It provides registration and login, a protected monitoring dashboard, API management, manual health checks, and monitoring history.

## Requirements

- Node.js 22.12 or newer (or Node.js 20.19 or newer)
- npm
- The APIWatch backend running locally or at a configured API URL

## Local development

From the repository root, install the frontend dependencies:

```bash
npm --prefix client install
```

Copy `client/.env.example` to `client/.env.local`. Set `VITE_API_BASE_URL` to the backend API base URL, such as `http://localhost:5000/api`. This value is bundled into the browser and must not contain credentials or secrets.

Start the backend separately following the root README, then run:

```bash
npm --prefix client run dev
```

The local Vite server listens on `127.0.0.1:5173` and proxies `/api/` requests to `127.0.0.1:5000`. If you change the backend host or port, update `client/vite.config.js` or configure the appropriate public `VITE_API_BASE_URL`.

## Available scripts

- `npm --prefix client run dev` — start the Vite development server.
- `npm --prefix client run lint` — run Oxlint.
- `npm --prefix client run build` — create the production bundle in `client/dist`.
- `npm --prefix client run preview` — preview the production bundle locally.

The production hosting platform must serve the generated static files and route frontend paths such as `/dashboard`, `/apis`, and `/history` back to `index.html`. Configure the frontend API URL and backend CORS allowlist for the deployed origins.
