ARG NETKIT_TARGET=runtime
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY src ./src
COPY public ./public
COPY server ./server
COPY index.html offline.js worker.js tsconfig.json vite.config.js LICENSE ./
RUN npm run team:types && npm run build
COPY Dockerfile README.md ./
COPY scripts/demo-version.js ./scripts/
RUN node scripts/demo-version.js > /app/demo-version
FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=4180 NETKIT_BIND=0.0.0.0
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY LICENSE ./
COPY server ./server
COPY src/core ./src/core
COPY src/net.ts src/plan.ts src/language.ts src/demo-accounts.ts src/example.ts src/provision.ts ./src/
USER node
EXPOSE 4180
CMD ["node","server/start.ts"]

FROM postgres:18-alpine AS team-demo
COPY --from=build /app/demo-version /app/demo-version
COPY --from=runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=runtime /app /app
WORKDIR /app
USER postgres
ENV NODE_ENV=production
EXPOSE 4191
ENTRYPOINT ["node","server/sandbox.ts"]

FROM ${NETKIT_TARGET} AS production
