# 🌿 EcoTracker – Full Stack Setup

**React + Node.js + MySQL**

```
ecotracker/
├── database/
│   └── schema.sql          ← Run this first in MySQL
├── backend/                ← Node.js / Express API  (port 3001)
│   ├── server.js
│   ├── db.js
│   ├── .env.example        ← Copy to .env and fill in your values
│   ├── middleware/
│   │   └── auth.js
│   └── routes/
│       ├── auth.js         POST /api/auth/register|login|logout
│       ├── user.js         GET/PUT /api/user/me|profile|prefs
│       ├── entries.js      GET/POST/DELETE /api/entries
│       └── goal.js         GET/PUT /api/goal  |  GET/POST /api/nlog
└── frontend/               ← React + Vite  (port 5173)
    ├── index.html
    ├── vite.config.js
    └── src/
        ├── main.jsx
        └── App.jsx         ← Your existing EcoTracker UI
```

---

## 1 — MySQL: Create the database

```bash
mysql -u root -p < database/schema.sql
```

This creates the `ecotracker` database and all tables:
- `users`        – accounts (bcrypt passwords)
- `user_prefs`   – dark mode, notifications, location
- `user_goals`   – daily CO₂ target (default 80g)
- `entries`      – CO₂ sessions
- `entry_apps`   – apps within each session
- `nlog`         – notification dedup log
- `sessions`     – JWT token revocation

---

## 2 — Backend: Node.js API

```bash
cd backend
cp .env.example .env
# Edit .env — set DB_PASS and JWT_SECRET
npm install
npm run dev        # or: npm start
```

API runs on **http://localhost:3001**

| Method | Path                  | Description              |
|--------|-----------------------|--------------------------|
| POST   | /api/auth/register    | Create account           |
| POST   | /api/auth/login       | Login → JWT token        |
| POST   | /api/auth/logout      | Revoke token             |
| GET    | /api/user/me          | Profile + prefs + goal   |
| PUT    | /api/user/profile     | Update name              |
| PUT    | /api/user/prefs       | Dark mode / notifications|
| GET    | /api/entries          | All CO₂ entries          |
| POST   | /api/entries          | Log new session          |
| DELETE | /api/entries/:id      | Delete a session         |
| GET    | /api/goal             | Get daily goal           |
| PUT    | /api/goal             | Update daily goal        |
| GET    | /api/nlog             | Notification flags       |
| POST   | /api/nlog             | Set notification flag    |
| GET    | /api/health           | Server health check      |

---

## 3 — Frontend: React + Vite

```bash
cd frontend
npm install
npm run dev
```

Opens at **http://localhost:5173**

Vite auto-proxies all `/api/*` requests to `http://localhost:3001` — no CORS issues in development.

### For production build:

```bash
cd frontend
npm run build          # outputs to frontend/dist/
# Serve dist/ with nginx / serve / your hosting platform
# Set FRONTEND_URL in backend/.env to your production domain
```

---

## Environment Variables (backend/.env)

| Variable        | Default      | Description                          |
|-----------------|--------------|--------------------------------------|
| DB_HOST         | localhost    | MySQL host                           |
| DB_PORT         | 3306         | MySQL port                           |
| DB_USER         | root         | MySQL username                       |
| DB_PASS         | —            | MySQL password (**required**)        |
| DB_NAME         | ecotracker   | Database name                        |
| JWT_SECRET      | —            | Long random secret (**required**)    |
| JWT_EXPIRES_IN  | 7d           | Token lifespan                       |
| PORT            | 3001         | API server port                      |
| FRONTEND_URL    | localhost:5173 | CORS origin for production         |

---

## Quick Start (all 3 together)

```bash
# Terminal 1 – MySQL already running

# Terminal 2 – Backend
cd backend && npm run dev

# Terminal 3 – Frontend
cd frontend && npm run dev
```

Open http://localhost:5173 → Register → Start tracking! 🌿
