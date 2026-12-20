# APIWatch

## Smart API Health Monitoring and Performance Dashboard

APIWatch is a full-stack MERN application for monitoring API availability and performance. It provides a centralized dashboard for tracking endpoint status, response times, uptime, and health trends.

## Technology stack

- React.js with Vite
- Node.js and Express.js
- MongoDB and Mongoose
- Axios
- Recharts
- JWT and bcrypt

## Project structure

```text
APIWatch/
├── client/   # React frontend
└── server/   # Express and MongoDB backend
```

## Getting started

### Requirements

- Node.js 22.12 or newer (or Node.js 20.19 or newer)
- npm
- MongoDB, local or hosted

### Frontend

From the repository root:

```bash
npm --prefix client install
npm --prefix client run dev
```

Copy `client/.env.example` to `client/.env.local` and set `VITE_API_BASE_URL` to the backend API origin (for local development, `http://localhost:5000/api`). The value is public frontend configuration; never put secrets in `VITE_*` variables.

### Backend

From the repository root:

```bash
npm --prefix server install
npm --prefix server run dev
```

Copy `server/.env.example` to `server/.env`. Set `MONGODB_URI` to your MongoDB connection string, generate a unique random `JWT_SECRET` of at least 32 characters, choose an appropriate JWT expiry, and set `CORS_ORIGINS` to the comma-separated frontend origins allowed to call the API. The example origins are for local Vite development; replace them for deployment. Never commit environment files containing secrets.

For production, start the backend with `npm --prefix server start`. Build the frontend with `npm --prefix client run build`; the static output is written to `client/dist`.

## Dashboard

The responsive React dashboard includes login and registration, a protected overview, API management, manual checks, and monitoring history. JWTs are kept in browser session storage for the active tab session. The frontend reads the backend base URL from `VITE_API_BASE_URL`, falling back to `/api` for same-origin deployments.

The authenticated `GET /api/dashboard/summary` endpoint supplies API totals, latest per-API status, and 24-hour check metrics. `GET /api/monitoring/history` supplies bounded, filterable history for charts and incident logs. Dashboard uptime is the ratio of successful recorded checks to all recorded checks in the last 24 hours, not a time-weighted SLA. APIs without a check appear as `UNKNOWN`.

## Authentication API

- `POST /api/auth/register` — JSON body: `{ "name": "Ada", "email": "ada@example.com", "password": "a-long-password" }`. Returns a JWT and safe user profile.
- `POST /api/auth/login` — JSON body: `{ "email": "ada@example.com", "password": "a-long-password" }`. Returns a JWT and safe user profile.
- `GET /api/auth/me` — requires `Authorization: Bearer <token>` and returns the authenticated user's safe profile.

Passwords must be at least 8 characters and no more than 72 UTF-8 bytes. Email addresses are trimmed and stored in lowercase. Password hashes are never included in API responses.

The browser logout action clears the tab's session token; signed tokens remain valid at the backend until their configured expiry. Use an appropriately short production expiry; immediate server-side invalidation would require a revocation/session mechanism.

Run backend integration tests with:

```bash
npm --prefix server test
```

## Monitored API management

All API-management routes require `Authorization: Bearer <token>`:

- `POST /api/apis` — create with JSON `{ "name": "Public API", "url": "https://api.example.com/health", "method": "GET", "description": "Optional" }`.
- `GET /api/apis` — list the authenticated user's APIs.
- `GET /api/apis/:id` — retrieve one owned API.
- `PUT /api/apis/:id` — replace its details using the same fields as create.
- `DELETE /api/apis/:id` — delete an owned API.

Only HTTP(S) URLs resolving exclusively to public IP addresses are accepted. Local, private, link-local, metadata, and selected sensitive service-port targets are rejected.

## Manual API health checks

- `POST /api/apis/:id/check` — requires `Authorization: Bearer <token>` and checks an API owned by the authenticated user. Checks support only the saved `GET` or `HEAD` method; other configured methods are recorded as `DOWN` without making a request.

Each check stores its `UP`/`DOWN` status, HTTP status code when available, response time in milliseconds, timestamp, and a safe failure category. Requests have a 10-second limit, read at most 64 KiB of response data, and follow at most three redirects. DNS is re-resolved and checked before every connection and redirect; the connection is pinned to a validated public IP address. Response bodies are discarded. To bound outbound resource use, the backend allows one active check per API and two concurrent checks per user in each server process; excess requests receive `429`. Checks can be triggered manually from the API management page; active APIs are also checked automatically every five minutes.

## Automatic monitoring

Active APIs are checked automatically every five minutes by the backend scheduler. APIs default to active; set `isActive` to `false` on create or update to pause automatic checks, and set it back to `true` to resume them. Each scheduler scan streams API records and processes at most two at a time, reusing the same secure monitoring service and its per-API/per-user limits. A failed check is recorded and does not prevent later APIs from being checked. The scheduler stops and waits for an active scan during graceful SIGINT/SIGTERM shutdown.

The scheduler and concurrency limits are in-memory and run independently in each server process. With multiple instances, each instance starts its own five-minute schedule and may duplicate checks; effective concurrency limits also multiply by the instance count. Use a shared distributed scheduler/lease or job queue before running multiple production instances if checks must be coordinated.

## Production readiness

Deploy behind HTTPS, configure `CORS_ORIGINS` with only the exact trusted frontend origins, and provide `MONGODB_URI`, a unique high-entropy `JWT_SECRET`, `JWT_EXPIRES_IN`, and `PORT` through the hosting platform's secret/configuration manager. Do not copy real credentials into frontend `VITE_*` variables or commit `.env` files. Ensure MongoDB backups and network access controls are configured. The in-memory scheduler runs once per server process, so coordinate monitoring through a distributed scheduler/lease before deploying multiple backend instances.
