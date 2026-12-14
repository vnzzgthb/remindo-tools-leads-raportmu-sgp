FROM node:20-alpine

# Install timezone data so cron jobs follow Asia/Jakarta
RUN apk add --no-cache tzdata

WORKDIR /app

# Copy package manifests and install dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy application source
COPY . .

# Keep a clean copy of sample DB outside mounted volumes & ensure runtime dirs exist
RUN mkdir -p /app/Database /app/auth_info_baileys /app/storage /app/defaults \
  && if [ -f /app/Database/Database.example.xlsx ]; then cp /app/Database/Database.example.xlsx /app/defaults/Database.example.xlsx; fi

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0
ENV TZ=Asia/Jakarta
ENV DATA_DIR=/app/storage

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1 || exit 1

CMD ["node", "server.cjs"]
