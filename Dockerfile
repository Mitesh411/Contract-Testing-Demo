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
ENV NODE_ENV=production DB_PROVIDER=postgresql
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
# `npm start` applies pending migrations first.
CMD ["npm", "start"]

FROM base AS consumer
ENV NODE_ENV=production
RUN npm ci --omit=dev --ignore-scripts --workspace consumer
COPY --from=build /app/apps/consumer/dist apps/consumer/dist
USER node
CMD ["node", "apps/consumer/dist/index.js"]
