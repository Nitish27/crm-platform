ALTER TABLE "CalendarMeeting" ADD COLUMN "recap" JSONB
  CHECK ("recap" IS NULL OR jsonb_typeof("recap") = 'object');
