FROM node:22-alpine AS builder

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml nest-cli.json ./
COPY apps/api-gateway/package.json apps/api-gateway/package.json
COPY libs/shared/package.json libs/shared/package.json

RUN pnpm install --frozen-lockfile

COPY libs/shared libs/shared
COPY apps/api-gateway apps/api-gateway

RUN pnpm --filter @event-ticketing/shared build
RUN pnpm --filter @event-ticketing/api-gateway build

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api-gateway/package.json apps/api-gateway/package.json
COPY libs/shared/package.json libs/shared/package.json

RUN pnpm install --frozen-lockfile --prod

COPY --from=builder /app/libs/shared/dist ./libs/shared/dist
COPY --from=builder /app/apps/api-gateway/dist ./apps/api-gateway/dist

USER node
WORKDIR /app/apps/api-gateway

CMD ["node", "dist/main.js"]
