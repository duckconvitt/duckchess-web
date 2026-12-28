# ==============================================================================
# Stage 1: Build Frontend SPA & Stockfish 19 WASM Assets
# ==============================================================================
FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .
RUN npm run build && rm -rf dist/_mahiru_pack dist/_dopamine_pack dist/_aatrox_pack

# ==============================================================================
# Stage 2: Production Runtime (Node 22 Built-in SQLite + Python edge-tts Worker)
# ==============================================================================
FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080
ENV PYTHON_BIN=/opt/tts-venv/bin/python3
ENV DUCKCHESS_DB_PATH=/data/duckchess.sqlite
ENV TTS_CACHE_DIR=/data/tts_cache

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
  && python3 -m venv /opt/tts-venv \
  && /opt/tts-venv/bin/pip install --no-cache-dir edge-tts \
  && apt-get clean \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data/tts_cache

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY backend ./backend
COPY cloudflare ./cloudflare
COPY server.mjs ./server.mjs

RUN mkdir -p /data/tts_cache && chown -R node:node /app /data

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.mjs"]
