# syntax=docker/dockerfile:1.7
FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
RUN npm ci -w @match-vagas/web --include-workspace-root=false
COPY apps/web apps/web
RUN npm run build -w @match-vagas/web

FROM nginxinc/nginx-unprivileged:1.31-alpine AS runtime
COPY apps/web/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
