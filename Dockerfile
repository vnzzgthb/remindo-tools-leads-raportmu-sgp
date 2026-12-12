FROM node:20-alpine

# Install timezone data so cron jobs follow Asia/Jakarta
RUN apk add --no-cache tzdata

WORKDIR /app

# Copy package manifests and install dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy application source
COPY . .

# Ensure runtime directories exist
RUN mkdir -p /app/Database /app/auth_info_baileys /app/storage

ENV NODE_ENV=production
ENV PORT=3000
ENV TZ=Asia/Jakarta
ENV DATA_DIR=/app/storage

EXPOSE 3000

CMD ["node", "server.cjs"]
