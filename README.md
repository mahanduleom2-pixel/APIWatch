# APIWatch – Smart API Health Monitoring & Performance Dashboard

APIWatch is a full-stack web application that helps developers monitor the availability and performance of their APIs. It provides manual and automatic health checks, response-time tracking, uptime statistics, monitoring history, and a centralized dashboard.

## Features and Functionality

- **User Authentication:** Secure registration and login using bcrypt password hashing and JWT authentication.
- **API Management:** Add, edit, delete, pause, and resume monitored APIs.
- **Manual Health Checks:** Check API availability using GET and HEAD requests.
- **Automatic Monitoring:** Automatically monitors active APIs every five minutes.
- **Performance Tracking:** Records response times, HTTP status codes, and monitoring timestamps.
- **Dashboard:** Displays monitoring statistics, API status, and performance information.
- **Monitoring History:** View previous checks and failure records.
- **URL Security:** Validates API URLs and blocks private, local, and metadata addresses to help prevent SSRF attacks.
- **Responsive Interface:** Designed to work on desktop, tablet, and mobile screens.

## Technologies Used

| Area | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript, CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcrypt |
| HTTP Requests | Axios |
| Charts | Recharts |
| Scheduling | node-cron |
| Testing | Backend integration tests |
| Development Assistance | Code0 |

## Application Architecture

APIWatch follows a client-server architecture.

```mermaid
flowchart TD
    A[User] --> B[React Frontend]
    B --> C[Express REST API]
    C --> D[JWT Authentication]
    C --> E[API Management]
    C --> F[Monitoring Engine]
    F --> G[External APIs]
    F --> H[Monitoring Results]
    E --> I[(MongoDB)]
    H --> I
    J[node-cron Scheduler] --> F
    I --> C
    C --> B
```

**Architecture overview:**

1. The React frontend communicates with the Express backend through REST API endpoints.
2. JWT middleware protects authenticated routes.
3. MongoDB stores users, monitored APIs, and monitoring results.
4. The monitoring engine performs secure health checks against configured APIs.
5. The node-cron scheduler triggers automatic monitoring every five minutes.
6. Dashboard and history endpoints provide monitoring data to the frontend.

## Setup and Installation

### Prerequisites

Install the following:

- Node.js and npm
- MongoDB Community Server or a MongoDB Atlas database
- Git

### 1. Clone the repository

```bash
git clone https://github.com/mahanduleom2-pixel/APIWatch.git
cd APIWatch
```

### 2. Set up the backend

```bash
cd server
npm install
```

Create a `.env` file in the `server` directory using `.env.example` as a reference.

Configure the required environment variables, including your MongoDB connection string and JWT configuration. Use your own secure JWT secret and never commit real credentials.

For a local MongoDB installation, the database connection string can be:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/apiwatch
```

### 3. Start the backend

From the `server` directory:

```bash
npm run dev
```

The backend runs on port 5000 by default.

Health endpoint:

```text
http://127.0.0.1:5000/api/health
```

### 4. Set up the frontend

Open a second terminal:

```bash
cd client
npm install
```

Create the frontend environment file using `client/.env.example` as a reference. Configure any required frontend variables according to that example.

### 5. Start the frontend

From the `client` directory:

```bash
npm run dev
```

Open the local frontend address displayed by Vite, normally:

```text
http://127.0.0.1:5173/
```

The Vite development server proxies API requests to the backend.

## Running Tests and Production Build

Backend tests:

```bash
cd server
npm test
```

Frontend lint:

```bash
cd client
npm run lint
```

Frontend production build:

```bash
npm run build
```

## Screenshots and Demonstration

Screenshots of the actual application will be added here.

| Screenshot | Description |
|---|---|
| Dashboard | Monitoring statistics and API status |
| API Management | Add, edit, pause, and manage APIs |
| Monitoring History | Historical checks and response times |
| Authentication | Registration and login |

## Screenshots

### Dashboard
![APIWatch Dashboard](docs/screenshots/dashboard.png)

### Monitored APIs
![Monitored APIs](docs/screenshots/apis.png)

### Monitoring History
![Monitoring History 1](docs/screenshots/history1.png)

![Monitoring History 2](docs/screenshots/history2.png)

### Login Page
![Login Page](docs/screenshots/login.png)


## Demonstration Video

[Watch the APIWatch Demo](https://drive.google.com/file/d/1X_WQ9cUsTBRa3VqaKUGC7ncryuZ5Wh-g/view?usp=drive_link)

## AI Development Experience – Code0

Code0 was used as an AI-assisted development tool throughout the development of APIWatch. It helped plan the project, implement features, review code, identify issues, and support testing.

The development process was divided into phases. I reviewed the proposed plans, approved implementation tasks, tested the resulting functionality, and worked through issues identified during verification.

### Specific tasks completed with Code0

1. **Project Initialization:** Used Code0 to establish the React/Vite frontend, Express backend, dependencies, project structure, and configuration files.

2. **Authentication and Security:** Used Code0 to implement user registration, login, password hashing, JWT authentication, protected routes, and secure API URL validation.

3. **API Health Monitoring:** Used Code0 to develop the monitoring engine, including GET and HEAD health checks, response-time recording, failure handling, and monitoring history.

4. **Automatic Monitoring Scheduler:** Used Code0 to implement five-minute automatic monitoring using node-cron, including bounded execution, overlap prevention, and graceful shutdown.

5. **Frontend Dashboard and Verification:** Used Code0 to build dashboard pages, API management, charts, and history views, and to support integration testing, security reviews, and final project verification.

### What I learned

Using Code0 helped me understand how to break a full-stack application into manageable development phases, work with AI-generated code, review implementation decisions, debug integration issues, and verify functionality through automated and manual testing.

AI assistance was used as part of the development workflow, while I reviewed the implementation and tested the application locally.

## Current Project Limitations

- The application has been tested locally; a live production deployment has not yet been verified.
- Server-side JWT revocation on logout is not implemented.
- Authentication rate limiting should be added before production use.
- The automatic scheduler uses in-memory coordination and needs distributed scheduling before running multiple backend instances.

## Repository

**GitHub:** https://github.com/mahanduleom2-pixel/APIWatch

---

Developed as a full-stack API monitoring project for the Frigga Cloud Software Developer Internship assessment.