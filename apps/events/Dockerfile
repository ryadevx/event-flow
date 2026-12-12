FROM node:22-alpine AS builder

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml nest-cli.json ./
COPY apps/events/package.json apps/events/package.json
COPY libs/shared/package.json libs/shared/package.json

RUN pnpm install --frozen-lockfile

COPY libs/shared libs/shared
COPY apps/events apps/events

RUN pnpm --filter @event-ticketing/shared build
RUN pnpm --filter events build

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/events/package.json apps/events/package.json
COPY libs/shared/package.json libs/shared/package.json

RUN pnpm install --frozen-lockfile --prod

COPY --from=builder /app/libs/shared/dist ./libs/shared/dist
COPY --from=builder /app/apps/events/dist ./apps/events/dist

USER node
WORKDIR /app/apps/events

CMD ["node", "dist/main.js"]
