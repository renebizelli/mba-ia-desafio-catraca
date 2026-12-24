FROM node:24-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS gates
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY db ./db
COPY src ./src
COPY test ./test
CMD ["sh", "-c", "npx tsc && node --test 'test/*.test.ts'"]

FROM base AS app
RUN npm ci --omit=dev --no-audit --no-fund
COPY db ./db
COPY src ./src
USER node
EXPOSE 3000
CMD ["node", "src/server.ts"]
