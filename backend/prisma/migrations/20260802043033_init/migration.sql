-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'OFFICE_MANAGER');

-- CreateEnum
CREATE TYPE "AuthEventType" AS ENUM ('LOGIN', 'LOGOUT', 'FAILED_LOGIN');

-- CreateEnum
CREATE TYPE "PredictionMetric" AS ENUM ('CLIENTS_COUNT', 'REVENUE', 'OPS_COUNT');

-- CreateEnum
CREATE TYPE "AnomalySeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "AnalysisStatus" AS ENUM ('PENDING', 'COMPLETED');

-- CreateEnum
CREATE TYPE "NotificationSourceType" AS ENUM ('ANOMALY', 'PASSWORD_RESET');

-- CreateTable
CREATE TABLE "Office" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "region" TEXT,

    CONSTRAINT "Office_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "officeId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "passwordResetRequested" BOOLEAN NOT NULL DEFAULT false,
    "passwordResetRequestedAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthActivityLog" (
    "id" TEXT NOT NULL,
    "eventType" "AuthEventType" NOT NULL,
    "emailSnapshot" TEXT NOT NULL,
    "fullNameSnapshot" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuthActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KpiSnapshot" (
    "id" TEXT NOT NULL,
    "officeId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "clientsCount" INTEGER NOT NULL,
    "opsCount" INTEGER NOT NULL,
    "revenue" DECIMAL(65,30) NOT NULL,
    "avgWaitTimeMin" DECIMAL(65,30),
    "avgProcessingTimeMin" DECIMAL(65,30),
    "parcelVolume" INTEGER NOT NULL,
    "avgParcelDelayDays" DECIMAL(65,30),
    "delayedParcelCount" INTEGER NOT NULL,
    "activeAgentsCount" INTEGER NOT NULL,
    "complaintsCount" INTEGER,

    CONSTRAINT "KpiSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PredictionSnapshot" (
    "id" TEXT NOT NULL,
    "officeId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "metric" "PredictionMetric" NOT NULL,
    "predictedValue" DECIMAL(65,30) NOT NULL,
    "confidenceLow" DECIMAL(65,30),
    "confidenceHigh" DECIMAL(65,30),

    CONSTRAINT "PredictionSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Anomaly" (
    "id" TEXT NOT NULL,
    "officeId" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "anomalyScore" DECIMAL(65,30) NOT NULL,
    "details" JSONB NOT NULL,
    "description" TEXT,
    "severity" "AnomalySeverity",
    "patternInsight" TEXT,
    "analysisStatus" "AnalysisStatus" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "Anomaly_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "recipientUserId" TEXT NOT NULL,
    "sourceType" "NotificationSourceType" NOT NULL,
    "sourceId" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIInsight" (
    "id" TEXT NOT NULL,
    "officeId" TEXT NOT NULL,
    "metric" "PredictionMetric" NOT NULL,
    "insightText" TEXT NOT NULL,
    "lastGeneratedAt" TIMESTAMP(3) NOT NULL,
    "stalenessKey" TEXT NOT NULL,

    CONSTRAINT "AIInsight_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_isActive_idx" ON "User"("isActive");

-- CreateIndex
CREATE INDEX "AuthActivityLog_emailSnapshot_idx" ON "AuthActivityLog"("emailSnapshot");

-- CreateIndex
CREATE UNIQUE INDEX "KpiSnapshot_officeId_periodStart_key" ON "KpiSnapshot"("officeId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "PredictionSnapshot_officeId_periodStart_metric_key" ON "PredictionSnapshot"("officeId", "periodStart", "metric");

-- CreateIndex
CREATE INDEX "Anomaly_officeId_occurredAt_idx" ON "Anomaly"("officeId", "occurredAt");

-- CreateIndex
CREATE INDEX "Notification_recipientUserId_isRead_idx" ON "Notification"("recipientUserId", "isRead");

-- CreateIndex
CREATE UNIQUE INDEX "AIInsight_officeId_metric_key" ON "AIInsight"("officeId", "metric");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KpiSnapshot" ADD CONSTRAINT "KpiSnapshot_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PredictionSnapshot" ADD CONSTRAINT "PredictionSnapshot_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Anomaly" ADD CONSTRAINT "Anomaly_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIInsight" ADD CONSTRAINT "AIInsight_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
