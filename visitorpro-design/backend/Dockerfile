# syntax=docker/dockerfile:1
# Build context: backend/. The OpenAPI file comes from the extra build context "docs" (../docs).

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
COPY --from=docs openapi.yaml /docs/openapi.yaml
ENV OPENAPI_PATH=/docs/openapi.yaml
RUN npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=docs openapi.yaml ./openapi.yaml
ENV OPENAPI_PATH=/app/openapi.yaml
USER node
EXPOSE 3000
CMD ["node", "dist/src/main.js"]
