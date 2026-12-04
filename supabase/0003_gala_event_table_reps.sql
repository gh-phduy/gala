-- Đại diện bàn: mỗi bàn tiệc có tối đa 1 người đại diện do Ban tổ chức điền ở /admin.
-- Sơ đồ công khai chỉ hiện tên, chức vụ, doanh nghiệp, số ghế; SĐT và ghi chú chỉ admin thấy.
-- Chạy lại không đổi gì.
SET LOCAL search_path TO gala;

CREATE TABLE IF NOT EXISTS "gala_event_table_reps" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "tableNo" INTEGER NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "jobTitle" VARCHAR(80) NOT NULL DEFAULT '',
    "company" VARCHAR(160) NOT NULL DEFAULT '',
    "phone" VARCHAR(30) NOT NULL DEFAULT '',
    "note" VARCHAR(300) NOT NULL DEFAULT '',
    "seatId" VARCHAR(32),
    "updatedByName" VARCHAR(120),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gala_event_table_reps_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "gala_event_table_reps_eventId_tableNo_key"
    ON "gala_event_table_reps"("eventId", "tableNo");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'gala_event_table_reps_eventId_fkey'
    ) THEN
        ALTER TABLE "gala_event_table_reps"
            ADD CONSTRAINT "gala_event_table_reps_eventId_fkey"
            FOREIGN KEY ("eventId") REFERENCES "gala_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

-- Như các bảng gala khác: chỉ Worker (vai trò postgres) đọc ghi, khóa API công khai không đọc được.
ALTER TABLE "gala_event_table_reps" ENABLE ROW LEVEL SECURITY;
