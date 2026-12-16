FROM node:24-bookworm-slim AS base
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci --include=dev
COPY prisma.config.ts tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
COPY scripts ./scripts
COPY tests ./tests
COPY data ./data
RUN npm run generate && npm run build && npm prune --omit=dev

FROM base
ENV NODE_ENV=production HOST=0.0.0.0 PORT=10000
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/generated ./generated
COPY package.json prisma.config.ts tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
COPY scripts ./scripts
COPY data ./data
USER node
EXPOSE 10000
CMD ["node", "--import", "tsx", "src/server.ts"]
