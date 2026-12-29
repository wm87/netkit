FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY src ./src
COPY public ./public
COPY server ./server
COPY index.html offline.js worker.js tsconfig.json vite.config.js LICENSE ./
RUN npm run team:types && npm run build
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=4180 NETKIT_BIND=0.0.0.0
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY LICENSE ./
COPY server ./server
COPY src/net.ts src/plan.ts src/language.ts ./src/
USER node
EXPOSE 4180
CMD ["node","server/start.ts"]
