FROM node:24-alpine AS build

WORKDIR /app

COPY package.json package-lock.json* ./
COPY frontend/package.json ./frontend/package.json
COPY backend/package.json ./backend/package.json
RUN npm ci

COPY backend ./backend
COPY mc-afk-bot ./mc-afk-bot
RUN npm run build --workspace backend

FROM node:24-alpine AS runtime

ENV NODE_ENV=production

WORKDIR /app

COPY package.json package-lock.json* ./
COPY frontend/package.json ./frontend/package.json
COPY backend/package.json ./backend/package.json
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/backend/dist ./backend/dist
COPY backend/scripts ./backend/scripts
COPY backend/db ./backend/db
COPY backend/prisma ./backend/prisma
COPY mc-afk-bot ./mc-afk-bot

RUN mkdir -p /app/backend/data /app/backend/runtime

EXPOSE 4000 8790-8890

CMD ["npm", "run", "start", "--workspace", "backend"]
