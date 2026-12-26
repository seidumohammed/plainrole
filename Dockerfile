FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
# OUTSIDE_JOBS=off shows only the jobs of our own companies.
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=10000 OUTSIDE_JOBS=himalayas,jobicy
# The user "node" owns the files, because stored pages are written to disk.
COPY --from=build --chown=node:node /app/.next/standalone ./
USER node
EXPOSE 10000
CMD ["sh", "-c", "node prepare.cjs && exec node server.js"]
