# Children's Location Monitoring System (CLMS) - Backend

## Project Overview
This backend powers the Children's Location Monitoring System (CLMS), a Node.js/Express service that receives live location data from IoT devices, evaluates geofence boundaries using PostGIS, and provides secure APIs for parents to manage children and safe zones.

The system includes:
- JWT Authentication: Email/password registration and login with protected routes via custom auth middleware.
- Geofencing Engine: PostGIS-based safe-zone checks for polygon and radius boundaries using spatial functions.
- IoT Webhook Ingestion: Real-time GPS and device health ingestion from Arduino/webhook clients.
- Device Liveness Monitor: A cron-based heartbeat monitor that marks inactive devices as offline.
- REST APIs: Endpoints for auth, device management, alert management, boundary management, and location webhook ingestion.

## Tech Stack
- Node.js
- Express.js
- PostgreSQL
- PostGIS extension
- node-cron
- jsonwebtoken
- pg (raw SQL)

## Prerequisites
Before running the backend, ensure the following are installed and configured:
- Node.js (LTS recommended)
- npm
- PostgreSQL
- PostGIS extension enabled in your target database

### Terminal-Only Setup (No GUI)
Use the commands below to install and configure PostgreSQL + PostGIS from the terminal.

1. Install PostgreSQL and PostGIS

Windows (PowerShell with winget):

```powershell
winget install PostgreSQL.PostgreSQL
winget install PostGIS.PostGIS
```

Ubuntu/Debian:

```bash
sudo apt update
sudo apt install -y postgresql postgresql-contrib postgis
```

macOS (Homebrew):

```bash
brew install postgresql postgis
brew services start postgresql
```

2. Start PostgreSQL service (if not already running)

Windows:

```powershell
Get-Service *postgres*
Start-Service postgresql*
```

Ubuntu/Debian:

```bash
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

macOS:

```bash
brew services start postgresql
```

3. Create a database user and database

```bash
psql -U postgres -d postgres
```

Then run inside the psql prompt:

```sql
CREATE USER clms_user WITH PASSWORD 'your_strong_password';
CREATE DATABASE clms OWNER clms_user;
\q
```

4. Enable PostGIS in your CLMS database

```bash
psql -U clms_user -d clms -c "CREATE EXTENSION IF NOT EXISTS postgis;"
```

5. Verify PostGIS is installed

```bash
psql -U clms_user -d clms -c "\dx"
```

You should see postgis listed in the extension output.

Enable PostGIS in your database (summary):

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
```

## Environment Variables
Create a `.env` file in the backend root. Example:

```env
# Database Config
DB_USER=postgres
DB_PASSWORD=your_local_db_password
DB_HOST=localhost
DB_PORT=5432
DB_NAME=clms_db

# Security
JWT_SECRET=add_your_secret_here
PORT=5000

# Traccar Integration
TRACCAR_API_URL=
TRACCAR_EMAIL=
TRACCAR_PASSWORD=

# Alerts
# Repeat zone-exit alerts while still outside a safe zone (in seconds)
ZONE_EXIT_RESEND_SECONDS=60

# Google OAuth
GOOGLE_CLIENT_ID=add_client_id_here
GOOGLE_CLIENT_SECRET=add_secret_here
GOOGLE_REDIRECT_URI=http://localhost:5000/api/auth/google/callback
```

## Installation & Setup
1. Clone the repository:

```bash
git clone <your-repo-url>
cd <your-repo>/backend
```

2. Install dependencies:

```bash
npm install
```

3. Configure environment variables:

```bash
cp .env.example .env
```

If `cp` is not available on your shell, create `.env` manually using the Environment Variables section above.

4. Initialize database schema and seed data:

```bash
npm run setup
```

`npm run setup` applies the schema, ensures alerts contract columns are present (`acknowledged`, `location`), and resets/seeds sample data.

5. Start the development server:

```bash
npm run dev
```

## API Endpoints
- `/api/auth`
  - `POST /api/auth/register`: Register user with email/password and role.
  - `POST /api/auth/login`: Login and receive JWT.

- `/api/devices` (protected)
  - `GET /api/devices`: Get all devices belonging to the authenticated parent.
  - `POST /api/devices`: Create a child/device for the authenticated parent.

- `/api/boundaries` (protected)
  - `GET /api/boundaries/:childId`: Get active safe zone for a child in frontend-friendly shape fields.
  - `POST /api/boundaries/:childId`: Create/overwrite child's safe zone (radius or polygon).
  - `DELETE /api/boundaries/:childId`: Delete a child's active safe zone.

- `/api/alerts` (protected)
  - `GET /api/alerts`: Get alerts for children that belong to the authenticated parent.
  - `PUT /api/alerts/:id/acknowledge`: Mark an alert as acknowledged.

- `/api/location/webhook`
  - `POST /api/location/webhook`: Ingest location heartbeat from device, evaluate geofence, persist records, and emit socket events.

## Notes
- Protected routes require:
  - `Authorization: Bearer <jwt_token>`
- Safe zone evaluations use:
  - `ST_Contains(...)` for polygon zones
  - `ST_DWithin(...)` for radius zones
- Device heartbeat monitoring runs every 1 minute via cron and updates offline status when heartbeat is stale (>5 minutes).
