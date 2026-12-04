# Web admin Park-On (Next.js standalone). Dipakai deploy/compose.dev.yml.
#   docker build -t parkon-web-admin .
#   docker run -p 3000:3000 -e PARKON_API_URL=http://<api>:8080 parkon-web-admin
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Retry lebih sabar untuk jaringan kantor yang kadang putus-sambung.
RUN npm config set fetch-retries 5 \
 && npm config set fetch-retry-mintimeout 20000 \
 && npm config set fetch-retry-maxtimeout 120000 \
 && npm config set fetch-timeout 600000 \
 && npm ci --no-audit --no-fund

FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ARG PARKON_WEB_VERSION=dev
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 \
    PARKON_WEB_VERSION=$PARKON_WEB_VERSION
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
USER app
EXPOSE 3000
CMD ["node", "server.js"]
