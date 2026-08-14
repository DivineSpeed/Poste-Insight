-- AIInsight is a disposable, regeneratable LLM-output cache (module I), not
-- user data — safe to truncate and let the eager staleness scan
-- (insightGeneration.queue.ts) repopulate it under the new content shape,
-- same as any other cache table's contents.
TRUNCATE TABLE "AIInsight";

-- AlterTable
ALTER TABLE "AIInsight" DROP COLUMN "insightText",
                        ADD COLUMN     "content" JSONB NOT NULL;
