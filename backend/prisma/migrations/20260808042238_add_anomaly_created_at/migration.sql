-- AlterTable
ALTER TABLE "Anomaly" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "Anomaly_analysisStatus_createdAt_idx" ON "Anomaly"("analysisStatus", "createdAt");
