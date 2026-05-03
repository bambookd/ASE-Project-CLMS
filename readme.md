# Child Location Monitoring System (CLMS)

A full-stack web application that allows parents to monitor their children's real-time location, define geofence safe zones, and receive instant safety alerts.

# Participant:

@bambookd (me)
@HiuuKun
@steamingbuns
@quangduy2410

## Table of Contents

- [Overview](#overview)
- [Tech Stack](#tech-stack)
- [Features](#features)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
  - [1. Clone the Repository](#1-clone-the-repository)
  - [2. Setup the Database](#2-setup-the-database)
  - [3. Configure Backend Environment](#3-configure-backend-environment)
  - [4. Run the Backend](#4-run-the-backend)
  - [5. Run the Frontend](#5-run-the-frontend)
- [Environment Variables](#environment-variables)
- [API Reference](#api-reference)
- [Traccar Integration](#traccar-integration)
- [Real-time Events (Socket.IO)](#real-time-events-socketio)
- [Database Schema](#database-schema)

---

## Overview

CLMS enables parents to:
- Track children's GPS location in real time on an interactive map
- Draw circular or polygon **safe zones** (geofences) around trusted areas
- Receive automatic **alerts** when a child exits a safe zone, loses signal, or a device goes offline
- View historical location and alert data per child

Location data is sourced from the **Traccar** open-source GPS tracking platform via webhooks and a polling service.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS v4, Radix UI, OpenLayers, Socket.IO Client |
| **Backend** | Node.js, Express.js v5, PostgreSQL, PostGIS, Socket.IO |
| **Auth** | JWT (JSON Web Tokens), Google OAuth 2.0 |
| **GPS Tracking** | Traccar (external service) |
| **Scheduling** | node-cron |
| **Package Managers** | npm (backend), pnpm (frontend) |

---

## Features

- **Authentication** — Email/password registration & login, plus Google OAuth 2.0 sign-in
- **Dashboard** — Summary stats: number of children monitored, active alerts, active safe zones, and recent alerts
- **Live Map** — Interactive OpenLayers map showing real-time child positions with status indicators
- **Safe Zone Drawing** — Draw circle or polygon geofences directly on the map; toggle zones active/inactive
- **Safe Zones Management** — List, inspect, and delete all configured safe zones
- **Alerts** — Geofence-exit, SOS, and device-offline alerts with acknowledge functionality; filter by status
- **History** — Browse location and alert history filtered by child
- **Device Protection Toggle** — Enable/disable active monitoring per child
- **Heartbeat Monitor** — Cron job marks devices as offline and fires an alert after 5 minutes of no heartbeat
- **Zone-exit Throttling** — Configurable cooldown prevents repeated zone-exit alerts for the same event

---

## Project Structure

```
ASE-assignment-final/
├── backend/
│   ├── src/
│   │   ├── server.js               # Express app entry point
│   │   ├── config/db.js            # PostgreSQL pool
│   │   ├── controllers/            # Route handlers
│   │   ├── Cron/                   # Scheduled jobs (heartbeat monitor)
│   │   ├── middleware/             # JWT auth middleware
│   │   ├── routes/                 # Express routers
│   │   ├── services/               # Business logic (Auth, Google, Socket, Traccar)
│   │   └── templates/              # HTML templates (OAuth redirect)
│   ├── db/
│   │   ├── schema.sql              # Table definitions (with PostGIS)
│   │   └── seed.sql                # Sample seed data
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.tsx                 # Root component & navigation
│   │   ├── api/                    # Axios wrappers for all API calls
│   │   ├── components/             # Shared UI components (MapView, shadcn/ui)
│   │   ├── context/                # React contexts (Auth, Children, SafeZones, Alerts)
│   │   ├── pages/                  # Full-page views (Dashboard, Map, Alerts, …)
│   │   └── utils/                  # Geofence helpers
│   └── package.json
├── howtotraccar.md                 # Traccar setup guide
└── readme.md
```

---

## Prerequisites

- **Node.js** v18+
- **PostgreSQL** 14+ with the **PostGIS** extension enabled
- **pnpm** (for the frontend) — install with `npm install -g pnpm`
- A [Traccar](https://www.traccar.org/) account (demo or self-hosted)
- A Google Cloud project with OAuth 2.0 credentials (optional, for Google login)

---

## Getting Started

### 1. Clone the Repository

```bash
git clone <repo-url>
cd ASE-assignment-final
```

### 2. Setup the Database

Connect to your PostgreSQL instance and run:

```sql
-- Enable PostGIS
CREATE EXTENSION IF NOT EXISTS postgis;
```

Then apply the schema:

```bash
psql -U <your_user> -d <your_db> -f backend/db/schema.sql
```

Optionally seed sample data:

```bash
psql -U <your_user> -d <your_db> -f backend/db/seed.sql
```

Or use the built-in script (after configuring the `.env`):

```bash
cd backend
npm run db:init
```

### 3. Configure Backend Environment

Create `backend/.env`:

```env
# Server
PORT=5000

# PostgreSQL
DB_HOST=localhost
DB_PORT=5432
DB_USER=your_db_user
DB_PASSWORD=your_db_password
DB_NAME=your_db_name

# JWT
JWT_SECRET=your_super_secret_key
JWT_EXPIRES_IN=1d

# Google OAuth (optional)
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=http://localhost:5000/api/auth/google/callback

# Traccar
TRACCAR_API_URL=https://demo.traccar.org/api
TRACCAR_EMAIL=your_traccar_email
TRACCAR_PASSWORD=your_traccar_password

# Socket.IO CORS (set to your frontend origin in production)
SOCKET_CORS_ORIGIN=http://localhost:5173

# Optional: zone-exit alert cooldown in seconds (default: 60)
ZONE_EXIT_RESEND_SECONDS=60
```

### 4. Run the Backend

```bash
cd backend
npm install
npm run dev        # development (nodemon)
# or
npm start          # production
```

The API will be available at `http://localhost:5000`.

### 5. Run the Frontend

```bash
cd frontend
pnpm install
pnpm dev
```

The app will be available at `http://localhost:5173`.

---

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `5000` | Backend server port |
| `DB_HOST` | Yes | — | PostgreSQL host |
| `DB_PORT` | No | `5432` | PostgreSQL port |
| `DB_USER` | Yes | — | PostgreSQL username |
| `DB_PASSWORD` | Yes | — | PostgreSQL password |
| `DB_NAME` | Yes | — | PostgreSQL database name |
| `JWT_SECRET` | Yes | — | Secret key for signing JWTs |
| `JWT_EXPIRES_IN` | No | `1d` | JWT expiry duration |
| `GOOGLE_CLIENT_ID` | No* | — | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | No* | — | Google OAuth client secret |
| `GOOGLE_REDIRECT_URI` | No* | — | Google OAuth callback URL |
| `TRACCAR_API_URL` | No | `https://demo.traccar.org/api` | Traccar API base URL |
| `TRACCAR_EMAIL` | No | — | Traccar account email |
| `TRACCAR_PASSWORD` | No | — | Traccar account password |
| `SOCKET_CORS_ORIGIN` | No | `*` | Allowed origin for Socket.IO |
| `ZONE_EXIT_RESEND_SECONDS` | No | `60` | Cooldown (seconds) between zone-exit alerts |

\* Required only if Google OAuth login is enabled.

---

## API Reference

All endpoints except auth and the webhook require a `Authorization: Bearer <token>` header.

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Register a new parent account |
| `POST` | `/api/auth/login` | Login with email & password |
| `GET` | `/api/auth/google` | Redirect to Google OAuth consent screen |
| `GET` | `/api/auth/google/callback` | Google OAuth callback |

**Register / Login body:**
```json
{ "email": "parent@example.com", "password": "secret", "role": "parent" }
```

**Response:**
```json
{ "token": "<jwt>", "user": { "id": 1, "email": "...", "role": "parent" } }
```

---

### Devices (Children)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/devices` | List all children for the authenticated parent |
| `POST` | `/api/devices` | Add a new child / device |
| `PUT` | `/api/devices/:id/protection` | Toggle active protection for a child |

**Add child body:**
```json
{ "name": "Alice", "device_token": "<traccar-device-id>" }
```

---

### Safe Zones (Boundaries)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/boundaries/:childId` | Get all safe zones for a child |
| `POST` | `/api/boundaries/:childId` | Create or update a safe zone |
| `DELETE` | `/api/boundaries/:childId` | Delete all safe zones for a child |
| `DELETE` | `/api/boundaries/:childId/:zoneId` | Delete a specific safe zone |

**Create zone body (circle):**
```json
{ "zone_type": "radius", "latitude": 10.776, "longitude": 106.700, "radius_meters": 200 }
```

**Create zone body (polygon):**
```json
{ "zone_type": "polygon", "coordinates": [[lat, lng], [lat, lng], ...] }
```

---

### Alerts

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/alerts` | Get all alerts for the authenticated parent's children |
| `PUT` | `/api/alerts/:id/acknowledge` | Acknowledge an alert |

---

### Webhook (Traccar)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/location/webhook` | Receive location update from Traccar |
| `POST` | `/api/location/webhook` | Receive location update from Traccar |

**Webhook payload fields:**
- `child_id` / `childId` — child's internal database ID
- `latitude` / `lat`
- `longitude` / `lng` / `lon`
- `accuracy_meters` / `accuracy`
- `battery_level` / `battery`

---

### Health Check

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Returns `{ "status": "ok" }` |

---

## Traccar Integration

See [howtotraccar.md](howtotraccar.md) for the full setup guide. The key steps are:

1. Register on [demo.traccar.org](https://demo.traccar.org/) (or a self-hosted instance).
2. Install the **Traccar Client** app on the child's phone; note the **Device Identifier**.
3. Use that Device Identifier as the `device_token` when adding a child in CLMS.
4. In Traccar's server settings, configure the forward URL:
   ```
   http://<your-server-ip>:5000/api/location/webhook
   ```
5. Set `TRACCAR_API_URL`, `TRACCAR_EMAIL`, and `TRACCAR_PASSWORD` in `backend/.env`.

---

## Real-time Events (Socket.IO)

The backend emits events to per-child rooms (`child_<id>_room`). The frontend joins a room by emitting `join_child_room` with the child's ID.

| Event | Direction | Description |
|---|---|---|
| `join_child_room` | Client → Server | Subscribe to a child's live updates |
| `location_update` | Server → Client | New GPS position received |
| `alert_created` | Server → Client | New safety alert triggered |
| `DEVICE_OFFLINE_ALERT` | Server → Client | Device heartbeat timed out |
| `child_status_update` | Server → Client | Child status changed (safe / danger / offline) |

---

## Database Schema

```
users              — Parent accounts (email, password_hash, role)
children           — Registered children (parent_id FK, device_token, status, battery_level)
location_history   — GPS pings (child_id FK, latitude, longitude, PostGIS geom)
safe_zones         — Geofences (child_id FK, zone_type: polygon|radius, PostGIS geometry)
alerts             — Safety events (child_id FK, alert_type, message, acknowledged)
```

PostGIS spatial indexes are created on all geometry columns for efficient containment queries.
