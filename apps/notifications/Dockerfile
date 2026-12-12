FROM node:22-alpine AS builder

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml nest-cli.json ./
COPY apps/notifications/package.json apps/notifications/package.json
COPY libs/shared/package.json libs/shared/package.json

RUN pnpm install --frozen-lockfile

COPY libs/shared libs/shared
COPY apps/notifications apps/notifications

RUN pnpm --filter @event-ticketing/shared build
RUN pnpm --filter notifications build

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/notifications/package.json apps/notifications/package.json
COPY libs/shared/package.json libs/shared/package.json

RUN pnpm install --frozen-lockfile --prod

COPY --from=builder /app/libs/shared/dist ./libs/shared/dist
COPY --from=builder /app/apps/notifications/dist ./apps/notifications/dist

USER node
WORKDIR /app/apps/notifications

CMD ["node", "dist/main.js"]
