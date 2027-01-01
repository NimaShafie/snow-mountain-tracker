# Setup Guide

This guide covers everything needed to run Snow Mountain Tracker locally or in a container.

## Prerequisites

- Node.js 20+
- Docker (optional, for containerized runs)
- A MySQL instance (only required when `DATABASE_ENABLED=true`)

## Service accounts & API keys

Snow Mountain Tracker relies on a few third-party providers. Create an account with each and grab an API key:

| Service | Purpose | URL |
| ------- | ------- | --- |
| Mapbox | Interactive map | https://www.mapbox.com/ |
| Visual Crossing | Weather & snowfall data | https://www.visualcrossing.com/weather-api/ |
| IPInfo | Location detection | https://ipinfo.io/ |
| MySQL | Bookings & accounts | https://www.mysql.com/ |

## Environment configuration

Copy each example file to its real counterpart by dropping the `.example` suffix, then fill in your own keys.

**Root** — `/.env.example` → `/.env`

```
NEXT_PUBLIC_MAPBOX_API_KEY=your_mapbox_key_here
```

**Frontend** — `/frontend/.env.local.example` → `/frontend/.env.local`

```
NEXT_PUBLIC_MAPBOX_API_KEY=your_mapbox_key_here
NEXT_PUBLIC_API_URL=http://localhost:5000
```

**Backend** — `/backend/.env.example` → `/backend/.env`

```
PORT=5000
IPINFO_TOKEN=ipinfo_token_here
VISUAL_CROSSING_WEATHER_API_KEY=visual_crossing_weather_api_key_here
NODE_ENV=development
DATABASE_ENABLED=false
MYSQL_HOST=mysql_host_here
MYSQL_USER=mysql_user_here
MYSQL_PASSWORD=mysql_password_here
MYSQL_DATABASE=mysql_database_here
MYSQL_PORT=3306
MYSQL_SERVER_PUBLIC_KEY_FILE=
```

`MYSQL_SERVER_PUBLIC_KEY_FILE` is optional. Set it to the path of MySQL's
`public_key.pem` when the account uses `caching_sha2_password` and the
connection is not protected by TLS — `mysql2` needs the server's RSA public
key to complete that login, and without it the first login after MySQL's
password cache is emptied (e.g. after a restart) fails and every database
route returns HTTP 500. Leave it blank if you connect over TLS or the user
authenticates with `mysql_native_password`.

In production the key is provided to the backend through a systemd drop-in, so
it is re-read on every start:

```ini
[Service]
LoadCredential=mysql-public-key:/var/lib/mysql/public_key.pem
Environment=MYSQL_SERVER_PUBLIC_KEY_FILE=%d/mysql-public-key
```

## Running with Docker

1. Install Docker ([installation guide](https://docs.docker.com/get-started/get-docker/)).
   On Windows, make sure Docker's `bin` folder is on your system `PATH` (e.g. `C:\Program Files\Docker\Docker\resources\bin`).
2. From the project root, run:

   ```bash
   docker-compose up --build
   ```

3. Open the app:
   - Frontend: http://localhost:3000/
   - Backend API: http://localhost:5000/

## Running locally

### Backend

```bash
cd backend
npm install
npm run dev     # or: npm start
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

## Testing & linting

```bash
# Backend
cd backend && npm test && npm run lint

# Frontend
cd frontend && npm run lint
```

## Database

MySQL stores accounts and booking data. Set the connection details in `backend/.env` and enable persistence with `DATABASE_ENABLED=true`. When disabled, the backend runs without a database for local development.

## Third-party API limits (free tiers)

- **Visual Crossing (weather):** 1,000 requests/day
- **Mapbox (map):** 50,000 loads
- **IPInfo (location):** 50,000 lookups/month
```
