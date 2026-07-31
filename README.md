# 🏆 Bracketeer - Tournament Management Platform

Bracketeer is a full-stack, real-time tournament management application designed for running sports and esports competitions. It features automated fixture creation, real-time scoreboards, standing calculations, interactive pan-and-zoom bracket visualization, and multi-format support.

---

## 🚀 Features

- **Multi-Format Tournament Support**:
  - 🏆 Single Elimination & Double Elimination
  - 🔄 Round Robin & Multi-Group Stage + Knockout
  - 🎯 Swiss System & Ladder Formats
- **Real-Time Live Scoreboard & Progression**:
  - WebSocket broadcasts for instant live match updates, bracket advancements, and standings calculations across all active sessions.
- **Interactive Bracket Visualization**:
  - Pan, zoom, drag, and reset viewport controls for large 16, 32, or 64 team brackets.
- **Security & Reliability**:
  - Rate-limited auth endpoints (`/auth/login`, `/auth/register`).
  - Production JWT secret validation.
  - Exception management and BSON validation.

---

## 🛠️ Stack & Architecture

- **Backend (`bracketeer-api`)**:
  - Python 3.12, FastAPI, Motor (Async MongoDB), Pydantic v2, PyJWT, SlowAPI, Pytest.
- **Frontend (`bracketeer-web`)**:
  - Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Vitest.
- **Database**:
  - MongoDB 7.0 (with compound indexes for high performance query performance).

---

## 🚦 Quick Start

### Option A: Running Locally

1. **Start MongoDB**:
   Ensure MongoDB is running locally on `mongodb://localhost:27017`.

2. **Start Backend API**:
   ```bash
   cd bracketeer-api
   ./venv/bin/uvicorn app.main:app --reload --port 8000
   ```

3. **Start Frontend Web App**:
   ```bash
   cd bracketeer-web
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser.

---

### Option B: Docker Compose

Run the entire application stack using Docker Compose:

```bash
docker-compose up --build
```

- Web App: [http://localhost:3000](http://localhost:3000)
- REST API Documentation: [http://localhost:8000/docs](http://localhost:8000/docs)
- API Health Check: [http://localhost:8000/health](http://localhost:8000/health)

---

## 🧪 Testing & Code Quality

Run tests and linters across the project:

```bash
# Run backend pytest suite
npm run test:api

# Run frontend unit tests
npm run test:web

# Run typescript typecheck
npm run typecheck:web

# Run linter
npm run lint:web
```

---

## 📜 License

MIT License