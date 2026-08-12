-- CreateTable
CREATE TABLE "PasswordRevealSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordRevealSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PasswordRevealSession_userId_key" ON "PasswordRevealSession"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordRevealSession_sessionHash_key" ON "PasswordRevealSession"("sessionHash");

-- AddForeignKey
ALTER TABLE "PasswordRevealSession" ADD CONSTRAINT "PasswordRevealSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
