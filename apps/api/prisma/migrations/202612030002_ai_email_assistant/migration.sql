BEGIN;

ALTER TABLE "MailDelivery" ADD COLUMN "crmDraftHash" VARCHAR(64);
ALTER TABLE "MailDelivery" DROP CONSTRAINT "MailDelivery_scope_check";
ALTER TABLE "MailDelivery" ADD CONSTRAINT "MailDelivery_scope_check" CHECK (
  ("kind" = 'crm-contact' AND "organizationId" IS NOT NULL AND "invitationId" IS NULL AND "invitationTokenHash" IS NULL
    AND "crmContactId" IS NOT NULL AND "crmMembershipId" IS NOT NULL AND "crmRequestKey" IS NOT NULL
    AND (("crmTemplateId" IS NOT NULL AND "crmDraftHash" IS NULL)
      OR ("crmTemplateId" IS NULL AND "crmDraftHash" IS NOT NULL AND "crmDraftHash" ~ '^[0-9a-f]{64}$')))
  OR ("kind" <> 'crm-contact' AND "crmContactId" IS NULL AND "crmTemplateId" IS NULL AND "crmDraftHash" IS NULL
    AND "crmMembershipId" IS NULL AND "crmRequestKey" IS NULL
    AND (("organizationId" IS NULL AND "invitationId" IS NULL AND "invitationTokenHash" IS NULL)
      OR ("organizationId" IS NOT NULL AND "invitationId" IS NOT NULL AND "invitationTokenHash" IS NOT NULL)))
);

COMMIT;
