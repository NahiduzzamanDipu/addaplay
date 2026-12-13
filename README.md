# AddaPlay (আড্ডাপ্লে)

> **Your Adda. Your People. Endless Games.**  
> *তোমার আড্ডা। তোমার মানুষ। অফুরন্ত খেলা।*

A mobile-first, real-time multiplayer party games platform built for Bangladeshi families, cousins, and friends hanging out in the same room together. No accounts or logins required—create a room, share the 6-character code or QR code, and let everyone's phone become a private game-master controller.

## Playable Games (v1)

| Game | Category | Players | Highlights |
|---|---|---|---|
| **Guess the Spy** (*গোয়েন্দা ধরো*) | Social Deduction | 3–12 | Classified dossier UI, tap/hold privacy shield, Spy briefing HUD, verbal/typed hints, secret voting, tie revotes, Host tie-break, Spy Last Chance + Banglish review |
| **Imposter Word** (*ইম্পোস্টার শব্দ*) | Word Games | 3–12 | Neon Chameleon theme, Imposter doesn't know they're the Imposter, simultaneous 1-word clue drops, live Clue Board voting, multi-round scoring |
| **Truth or Dare** (*ট্রুথ অর ডেয়ার*) | Party Challenges | 2–16 | Carnival spin wheel, Bangladeshi cultural modes (Family, Eid, Wedding & Holud, Cousins' Night, University), Truth/Dare/Mystery (+20), 1x Swap Card, live group ratings |
| **Who Is Most Likely To?** (*কে সবচেয়ে বেশি...?*) | Funny & Creative | 3–16 | Gold Award-Show Spotlight, 40+ curated Bangladeshi bilingual prompts, animated percentage bar races, confetti crowns & Adda Awards Ceremony |

Plus 6 Phase 3 games browsable in the **10-game / 7-category Library** (*Mafia/Werewolf*, *RangCard UNO-Style*, *Deshi Charades*, *Word Chain Blitz*, *Never Have I Ever*, *Bangladesh & World Quiz*) wired into the pluggable `BaseGameEngine` registry.

## Features

- **Zero-Login Multiplayer:** 6-character room codes (`K7P9XZ`), instant QR code invites, in-app QR camera scanner, shareable join links, and Open Public Rooms browser.
- **Strict Server-Authoritative Privacy:** Secret Spy/Imposter words and hidden votes are generated and validated exclusively on the FastAPI backend and projected per-socket so private state never leaks over the wire.
- **Resilient Real-Time Sync:** Per-room `asyncio.Lock` concurrency control, auto-reconnecting WebSockets with heartbeat, 90s mid-game reconnect state recovery, and 15s automatic host transfer on host disconnect.
- **Bangladeshi Cultural Experience:** Full English & Bangla (`EN / বাংলা`) interface and 170+ curated bilingual word pairs & questions, plus an in-app **Custom Pack Studio** to add your own family/cousin packs.
- **Commercial-Grade UX:** Dark & Light themes, Web Audio API sound effects (with mute), mobile vibration haptics, confetti celebrations, live emoji reactions, and installable PWA manifest & service worker.

## Architecture

- **Backend (`backend/`):** Python 3.12+, FastAPI, Uvicorn, native async WebSockets, SQLAlchemy 2 + Alembic migrations (SQLite default locally; PostgreSQL via `DATABASE_URL`), pluggable `RoomStateStore` (InMemory default; Redis via `REDIS_URL`), Pydantic v2, `pytest`.
- **Frontend (`frontend/`):** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Zustand, React Router v7, `qrcode.react`, `jsqr`, `canvas-confetti`, Vitest.

## Local Development

### 1. Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```
API docs available at `http://localhost:8000/docs`.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api` and `/ws` directly to `http://127.0.0.1:8000`.

### 3. Tests
```bash
# Backend (30 unit & WebSocket integration tests)
cd backend && pytest

# Frontend (TypeScript + Vitest + production build)
cd frontend && npm run test && npm run build
```

## Free Deployment on Render

This repository ships with a multi-stage [`Dockerfile`](./Dockerfile) and [`render.yaml`](./render.yaml) Blueprint that hosts both the built React PWA frontend and FastAPI + WebSocket backend in a **single free Render Web Service**:

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/NahiduzzamanDipu/addaplay)

Optional production environment variables:
- `DATABASE_URL`: Set a PostgreSQL URL (`postgresql+asyncpg://...` or Render's `postgres://...`, auto-normalized) for persistent match history & custom packs across deploys.
- `REDIS_URL`: Set a Redis URL for active room snapshot persistence.
