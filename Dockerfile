FROM node:20-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production

RUN corepack enable && corepack prepare pnpm@10.14.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY server/package.json server/package.json
COPY client/package.json client/package.json
COPY mobile/package.json mobile/package.json

RUN pnpm install --frozen-lockfile --filter server...

COPY server ./server

EXPOSE 4000
CMD ["pnpm", "--filter", "server", "start"]
