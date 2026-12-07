# Karvandor — server uchun obraz (backend + barcha Mini App ilovalar, bitta port)
FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY bots/admin-bot/package.json bots/admin-bot/
COPY bots/driver-bot/package.json bots/driver-bot/
COPY bots/cargo-bot/package.json bots/cargo-bot/
RUN npm ci --omit=dev -w backend --include-workspace-root=false
COPY backend backend
COPY apps apps
COPY supabase supabase
ENV PORT=3000 KARVANDOR_DATA_DIR=/data KARVANDOR_NO_QR=1
VOLUME /data
EXPOSE 3000
CMD ["node", "backend/scripts/start.js"]
