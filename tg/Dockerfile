FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/data
# Une police pour écrire le filigrane (pseudo + ID du fan) sur les photos.
RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core ffmpeg && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && mkdir -p /data && chown node:node /data
COPY index.js chat.js rules.js vault.js mass.js scripts.js integr.js calls.js extras.js tips.js trkset.js tiers.js tracking.js planning.js wallet.js ./
USER node
CMD ["node", "index.js"]
