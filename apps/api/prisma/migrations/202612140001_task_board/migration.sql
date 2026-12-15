BEGIN;

-- CreateEnum
CREATE TYPE "TaskStage" AS ENUM ('TODO', 'IN_PROGRESS', 'WAITING');

-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('HIGH', 'NORMAL', 'LOW');

-- AlterTable
ALTER TABLE "RecordActivity" ADD COLUMN     "priority" "TaskPriority" NOT NULL DEFAULT 'NORMAL',
ADD COLUMN     "stage" "TaskStage" NOT NULL DEFAULT 'TODO';

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_kind_completedAt_idx" ON "RecordActivity"("organizationId", "kind", "completedAt");

-- Only tasks have a stage or a priority of their own.
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_task_board_check"
  CHECK ("kind" = 'TASK' OR ("stage" = 'TODO' AND "priority" = 'NORMAL'));

COMMIT;
