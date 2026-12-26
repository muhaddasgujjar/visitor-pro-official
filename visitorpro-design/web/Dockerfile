# syntax=docker/dockerfile:1
# Build context: visitorpro-design/ (the console imports the shared modules in mobile/src).
#   docker build -f web/Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://api.example.com/v1 .

FROM node:24-bookworm-slim AS build
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
WORKDIR /src
COPY tokens ./tokens
COPY mobile/src ./mobile/src
COPY web ./web
WORKDIR /src/web
# Inlined into the browser bundle at build time.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_FILES_ORIGIN
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL NEXT_PUBLIC_FILES_ORIGIN=$NEXT_PUBLIC_FILES_ORIGIN NEXT_PUBLIC_GOOGLE_CLIENT_ID=$NEXT_PUBLIC_GOOGLE_CLIENT_ID NEXT_TELEMETRY_DISABLED=1
RUN test -n "$NEXT_PUBLIC_API_URL" && npm run build

# Only what `next start` needs. (npm prune stalls on the dev tools' peer conflicts; a clean install does not.)
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY web/package.json web/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/package.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /src/web/.next ./.next
COPY --from=build /src/web/public ./public
COPY --from=build /src/web/next.config.ts ./
USER node
EXPOSE 3001
CMD ["node_modules/.bin/next", "start", "--port", "3001"]
