# Build
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# Laufzeit
FROM node:26-alpine
LABEL org.opencontainers.image.source=https://github.com/vionyt/easyvzp \
      org.opencontainers.image.licenses=AGPL-3.0-only \
      org.opencontainers.image.description="EasyVZP – Verkehrszeichenpläne, selbst gehostet"
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/server/package.json ./apps/server/
COPY --from=build /app/apps/server/dist ./apps/server/dist
COPY --from=build /app/apps/server/data ./apps/server/data
COPY --from=build /app/catalog/catalog.json ./catalog/catalog.json
COPY --from=build /app/catalog/signs ./catalog/signs
COPY --from=build /app/catalog/LICENSES.md ./catalog/LICENSES.md
COPY --from=build /app/LICENSE ./LICENSE
COPY --from=build /app/apps/web/dist ./apps/web/dist
# Kachel-Cache und Export-PDFs (Volumes); Besitzer node, damit die benannten Volumes beschreibbar sind
RUN mkdir -p /data/tilecache /data/exports && chown node:node /data/tilecache /data/exports
ENV TILE_CACHE_DIR=/data/tilecache EXPORT_DIR=/data/exports
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/server/dist/index.js"]
