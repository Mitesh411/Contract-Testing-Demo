# Two images from one file: `--target provider` and `--target consumer`.

FROM node:24-bookworm-slim AS base
WORKDIR /app
# Prisma's engines need OpenSSL.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/provider/package.json apps/provider/
COPY apps/consumer/package.json apps/consumer/

FROM base AS build
RUN npm ci --ignore-scripts
COPY tsconfig.base.json ./
COPY apps apps
RUN DB_PROVIDER=postgresql npm run db:generate && npm run build

FROM base AS provider
# Inside a container the port must be open to the container network. What is reachable from
# outside is decided when the port is published; docker-compose.yml limits it to this computer.
ENV NODE_ENV=production DB_PROVIDER=postgresql HOST=0.0.0.0
RUN npm ci --omit=dev --ignore-scripts --workspace provider \
  && npm rebuild @prisma/engines
COPY apps/provider/prisma apps/provider/prisma
COPY apps/provider/prisma.config.ts apps/provider/
RUN npm run db:generate
COPY docs/openapi.yaml docs/
COPY --from=build /app/apps/provider/dist apps/provider/dist
USER node
WORKDIR /app/apps/provider
EXPOSE 3000
# Node runs directly, not through npm, so that it receives the stop signal and can finish
# requests in progress. Apply migrations first: `docker run <image> npm run db:migrate`.
CMD ["node", "dist/server.js"]

FROM base AS consumer
ENV NODE_ENV=production
RUN npm ci --omit=dev --ignore-scripts --workspace consumer
COPY --from=build /app/apps/consumer/dist apps/consumer/dist
USER node
CMD ["node", "apps/consumer/dist/index.js"]
