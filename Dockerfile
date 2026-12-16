FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY requirements.txt package.json package-lock.json ./
RUN python3 -m venv /opt/zeno-venv \
    && /opt/zeno-venv/bin/pip install --no-cache-dir -r requirements.txt \
    && npm ci --omit=dev --no-audit --no-fund
COPY . .
ENV NODE_ENV=production \
    PATH="/opt/zeno-venv/bin:${PATH}" \
    DATA_DIR=/app/data \
    PORT=3000
EXPOSE 3000
CMD ["node", "scripts/start.js"]
