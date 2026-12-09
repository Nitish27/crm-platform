CREATE TABLE "MailDelivery" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "kind" VARCHAR(30) NOT NULL,
  "payload" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sentAt" TIMESTAMPTZ(3),
  "failedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MailDelivery_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MailDelivery_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "MailDelivery_attempts_check" CHECK ("attempts" >= 0)
);
CREATE INDEX "MailDelivery_sentAt_nextAttemptAt_idx" ON "MailDelivery"("sentAt", "nextAttemptAt");
CREATE INDEX "MailDelivery_userId_kind_idx" ON "MailDelivery"("userId", "kind");
