# syntax=docker/dockerfile:1.7
# Contexto de construcción: la RAÍZ del repositorio (monorepo pnpm).
FROM node:24-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @finanzasmart/api...
RUN pnpm --filter @finanzasmart/api build
# Paquete de producción autocontenido: dist + db/migrations + dependencias de producción.
RUN pnpm --filter @finanzasmart/api --prod deploy --legacy /out

FROM node:24-slim AS runtime
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Aplica las migraciones pendientes y arranca la API.
CMD ["sh", "-c", "node dist/common/db/migrate-cli.js && exec node dist/main.js"]
