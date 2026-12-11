# PanierMalin MTL : serveur Express qui sert l'API et le frontend Vite compilé.
#   ./deploy.ps1 build      (ou docker build -t price-challenge .)

# --- Étape 1 : compilation du frontend (sert aussi d'image de dev : dépendances de dev incluses) ---
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js postcss.config.js tailwind.config.js ./
COPY src ./src
RUN npm run build

# --- Étape 2 : image d'exécution ---
FROM node:22-alpine
ARG APP_VERSION=dev
ENV NODE_ENV=production PORT=3001 APP_VERSION=$APP_VERSION
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY --from=build /app/dist ./dist
RUN mkdir -p server/.cache && chown -R node:node server/.cache
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/index.js"]
