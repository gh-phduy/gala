-- Đại diện bàn chọn theo thành viên ACTA (mã VN): một người có thể đại diện nhiều bàn.
-- Chạy lại không đổi gì.
SET LOCAL search_path TO gala;

ALTER TABLE "gala_event_table_reps" ADD COLUMN IF NOT EXISTS "userId" TEXT;
ALTER TABLE "gala_event_table_reps" ADD COLUMN IF NOT EXISTS "actaCode" VARCHAR(30) NOT NULL DEFAULT '';
ALTER TABLE "gala_event_table_reps" ADD COLUMN IF NOT EXISTS "photoUrl" VARCHAR(500) NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "gala_event_table_reps_eventId_actaCode_idx"
    ON "gala_event_table_reps"("eventId", "actaCode");
