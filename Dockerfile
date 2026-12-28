# Etapa 1: build
FROM oven/bun:1.3.12-alpine AS builder
WORKDIR /app

COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile

COPY . .
# Por defecto el build apunta a Cloudflare; aquí generamos un servidor Node.
ENV NITRO_PRESET=node-server
RUN bun run build

# Etapa 2: producción (.output ya incluye las dependencias necesarias)
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=80

COPY --from=builder /app/.output ./.output

USER node
EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/" || exit 1

CMD ["node", ".output/server/index.mjs"]
