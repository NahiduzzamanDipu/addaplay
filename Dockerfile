# Stage 1: Build React + Vite + Tailwind frontend
FROM node:22-alpine AS frontend-builder
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Stage 2: Hardened non-root FastAPI + Uvicorn serving API, WebSockets, and built SPA
FROM python:3.12-slim AS runtime
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ENVIRONMENT=production \
    FRONTEND_DIST_DIR=/app/frontend/dist \
    DATABASE_URL=sqlite+aiosqlite:////tmp/addaplay.db \
    ALLOWED_ORIGINS= \
    ENABLE_RATE_LIMITING=true

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r backend/requirements.txt asyncpg \
    && useradd --create-home --shell /usr/sbin/nologin addaplay

COPY --chown=addaplay:addaplay backend ./backend
COPY --chown=addaplay:addaplay --from=frontend-builder /build/frontend/dist ./frontend/dist

USER addaplay
WORKDIR /app/backend
EXPOSE 8000

CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*' --no-server-header"]
