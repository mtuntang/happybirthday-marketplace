# The live site: one image that serves the app and runs the migrations and the daily jobs.
FROM oven/bun:1.4.2-slim AS bun

FROM node:24-bookworm-slim
# openssl: Prisma's engine loads it
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx
WORKDIR /app
COPY . .
RUN bun install --frozen-lockfile && bun run build && rm -rf apps/web/.next/cache /root/.bun
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
USER node
CMD ["bun", "run", "start"]
