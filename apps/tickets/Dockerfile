FROM node:22-alpine AS builder

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml nest-cli.json ./
COPY apps/tickets/package.json apps/tickets/package.json
COPY libs/shared/package.json libs/shared/package.json

RUN pnpm install --frozen-lockfile

COPY libs/shared libs/shared
COPY apps/tickets apps/tickets

RUN pnpm --filter @event-ticketing/shared build
RUN pnpm --filter tickets build

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/tickets/package.json apps/tickets/package.json
COPY libs/shared/package.json libs/shared/package.json

RUN pnpm install --frozen-lockfile --prod

COPY --from=builder /app/libs/shared/dist ./libs/shared/dist
COPY --from=builder /app/apps/tickets/dist ./apps/tickets/dist

USER node
WORKDIR /app/apps/tickets

CMD ["node", "dist/main.js"]
