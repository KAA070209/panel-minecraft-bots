FROM node:24-alpine AS build

WORKDIR /app

COPY package.json package-lock.json* ./
COPY frontend/package.json ./frontend/package.json
COPY backend/package.json ./backend/package.json
RUN npm ci

COPY frontend ./frontend
ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
RUN npm run build --workspace frontend

FROM node:24-alpine AS runtime

WORKDIR /app

COPY package.json package-lock.json* ./
COPY frontend/package.json ./frontend/package.json
COPY backend/package.json ./backend/package.json
RUN npm ci --include=dev && npm cache clean --force

ENV NODE_ENV=production

COPY --from=build /app/frontend/.next ./frontend/.next
COPY --from=build /app/frontend/public ./frontend/public
COPY --from=build /app/frontend/next.config.ts ./frontend/next.config.ts
COPY --from=build /app/frontend/tsconfig.json ./frontend/tsconfig.json
COPY --from=build /app/frontend/package.json ./frontend/package.json

EXPOSE 3000

CMD ["npm", "run", "start", "--workspace", "frontend"]
