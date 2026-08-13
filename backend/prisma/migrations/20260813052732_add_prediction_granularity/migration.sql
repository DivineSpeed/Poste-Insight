-- PredictionSnapshot is a disposable BI/ML poll cache (module F), not user
-- data — safe to truncate and let the next poll cycle repopulate it under
-- the new dual-grain (daily + monthly) shape, same as any other cache
-- table's contents.
TRUNCATE TABLE "PredictionSnapshot";

-- CreateEnum
CREATE TYPE "PredictionGranularity" AS ENUM ('DAILY', 'MONTHLY');

-- DropIndex
DROP INDEX "PredictionSnapshot_officeId_periodStart_metric_key";

-- AlterTable
ALTER TABLE "PredictionSnapshot" ADD COLUMN     "granularity" "PredictionGranularity" NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "PredictionSnapshot_officeId_periodStart_metric_granularity_key" ON "PredictionSnapshot"("officeId", "periodStart", "metric", "granularity");
