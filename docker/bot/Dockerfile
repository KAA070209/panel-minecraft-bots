FROM node:22-bookworm-slim

WORKDIR /app

# Bot container image for MineBotPanel worker.
# The worker mounts/generates bot config and runs mc-afk-bot entrypoint.
COPY mc-afk-bot/package*.json ./mc-afk-bot/
RUN cd mc-afk-bot && npm install --omit=dev

COPY mc-afk-bot ./mc-afk-bot

ENV NODE_ENV=production
WORKDIR /app/mc-afk-bot
CMD ["node", "index.js"]