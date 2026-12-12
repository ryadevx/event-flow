FROM node:22-alpine AS builder

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml nest-cli.json ./
COPY apps/auth/package.json apps/auth/package.json
COPY libs/shared/package.json libs/shared/package.json

RUN pnpm install --frozen-lockfile

COPY libs/shared libs/shared
COPY apps/auth apps/auth

RUN pnpm --filter @event-ticketing/shared build
RUN pnpm --filter auth build

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/auth/package.json apps/auth/package.json
COPY libs/shared/package.json libs/shared/package.json

RUN pnpm install --frozen-lockfile --prod

COPY --from=builder /app/libs/shared/dist ./libs/shared/dist
COPY --from=builder /app/apps/auth/dist ./apps/auth/dist

USER node
WORKDIR /app/apps/auth

CMD ["node", "dist/main.js"]
