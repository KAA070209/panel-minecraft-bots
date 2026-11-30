FROM node:22-bookworm-slim

WORKDIR /app

COPY worker/package*.json ./worker/
RUN cd worker && npm install --omit=dev=false

# mc-afk-bot dibutuhkan worker untuk menjalankan bot Minecraft
COPY mc-afk-bot ./mc-afk-bot
RUN if [ -f mc-afk-bot/package.json ]; then cd mc-afk-bot && npm install --omit=dev --ignore-scripts; fi

COPY worker ./worker
RUN cd worker && npm run build

ENV NODE_ENV=production
WORKDIR /app/worker
CMD ["node", "dist/index.js"]