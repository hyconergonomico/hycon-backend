# Imagen del backend. Se compila en una etapa aparte para que la final
# solo lleve el codigo ya construido y las dependencias de produccion.
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json tsconfig.build.json prisma7.config.ts ./
COPY prisma ./prisma
COPY src ./src
# El cliente de Prisma se genera aqui para que siempre coincida con el esquema
RUN DATABASE_URL=postgresql://sin-uso pnpm exec prisma generate --config prisma7.config.ts
RUN pnpm exec tsc -p tsconfig.build.json

FROM node:22-alpine AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S app && adduser -S app -G app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json prisma7.config.ts ./
COPY prisma ./prisma
# Las subidas viven en un volumen: no se pierden al recrear el contenedor
RUN mkdir -p /app/uploads && chown -R app:app /app/uploads
USER app
EXPOSE 4000
# Las migraciones corren al arrancar: el contenedor es el unico que llega a la base
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy --config prisma7.config.ts && node dist/server.js"]
