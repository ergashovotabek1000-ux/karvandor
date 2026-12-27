# KARVANDOR — server uchun bitta obraz (backend + barcha Mini App ilovalar + botlar, bitta port).
#   standart:            node backend/scripts/start.js   (core API, rol panellari, rol botlari)
#   dilersiz rejim botlari: node bots/server.js           (docker-compose.yml da `bots` xizmati)
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY bots/admin-bot/package.json bots/admin-bot/
COPY bots/driver-bot/package.json bots/driver-bot/
COPY bots/cargo-bot/package.json bots/cargo-bot/
COPY bots/shop-bot/package.json bots/shop-bot/
RUN npm ci --omit=dev --workspaces --include-workspace-root && npm cache clean --force
COPY backend backend
COPY bots bots
COPY apps apps
COPY design design
COPY shared shared
COPY supabase supabase
ENV PORT=3000 KARVANDOR_DATA_DIR=/data KARVANDOR_NO_QR=1
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:${PORT:-3000}/health || exit 1
CMD ["node", "backend/scripts/start.js"]
