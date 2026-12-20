FROM node:24-slim

RUN npm install --global pnpm@12

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig.json ./
COPY src ./src
COPY migrations ./migrations
COPY scripts ./scripts

EXPOSE 3000

# The TypeScript runs as it is, through tsx: there is no build step.
CMD ["sh", "-c", "pnpm migrate && pnpm start"]
