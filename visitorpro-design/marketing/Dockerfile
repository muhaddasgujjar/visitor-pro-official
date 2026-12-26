# syntax=docker/dockerfile:1
# Build context: marketing/. The addresses are read while building (README "Before going live").

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG SITE_URL
ARG CONSOLE_URL
ARG APP_STORE_URL
ARG GOOGLE_PLAY_URL
ARG APP_DOWNLOAD_URL
ARG ANDROID_APK_URL
ARG GOOGLE_SITE_VERIFICATION
ARG BING_SITE_VERIFICATION
ARG INDEXNOW_KEY
ENV SITE_URL=$SITE_URL CONSOLE_URL=$CONSOLE_URL APP_STORE_URL=$APP_STORE_URL GOOGLE_PLAY_URL=$GOOGLE_PLAY_URL \
    APP_DOWNLOAD_URL=$APP_DOWNLOAD_URL ANDROID_APK_URL=$ANDROID_APK_URL \
    GOOGLE_SITE_VERIFICATION=$GOOGLE_SITE_VERIFICATION BING_SITE_VERIFICATION=$BING_SITE_VERIFICATION INDEXNOW_KEY=$INDEXNOW_KEY NEXT_TELEMETRY_DISABLED=1
RUN test -n "$SITE_URL" && test -n "$CONSOLE_URL" && npm run build

FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/package.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/next.config.ts ./
USER node
EXPOSE 3002
CMD ["node_modules/.bin/next", "start", "--port", "3002"]
