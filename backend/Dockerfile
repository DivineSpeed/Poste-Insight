FROM node:20-alpine
# Prisma's native query/schema engine binaries need OpenSSL, which Alpine
# doesn't ship by default — without this, the engine binary fails at runtime
# with an unhelpful "Could not parse schema engine response" error.
RUN apk add --no-cache openssl
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm install
COPY . .
EXPOSE 4000
CMD ["npm", "run", "dev"]
