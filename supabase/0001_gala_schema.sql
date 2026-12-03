-- Đại hội ACTA 2026: dữ liệu gala trong schema riêng `gala` (project Supabase dùng chung với app tạo thiệp).
-- Bản gốc: acta-main-server prisma/migrations/20261203090000_gala_event_2026. Chạy lại không đổi gì.
CREATE SCHEMA IF NOT EXISTS gala;
SET LOCAL search_path TO gala;


-- 1. CreateTable: gala_events
CREATE TABLE IF NOT EXISTS "gala_events" (
    "id" TEXT NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "community" VARCHAR(200) NOT NULL,
    "theme" VARCHAR(200) NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "venue" VARCHAR(200) NOT NULL,
    "venueShort" VARCHAR(120) NOT NULL,
    "address" VARCHAR(300) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "popupEnabled" BOOLEAN NOT NULL DEFAULT true,
    "popupConfig" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gala_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "gala_events_slug_key" ON "gala_events"("slug");
CREATE INDEX IF NOT EXISTS "gala_events_isActive_popupEnabled_idx" ON "gala_events"("isActive", "popupEnabled");

-- 2. CreateTable: gala_event_seats
CREATE TABLE IF NOT EXISTS "gala_event_seats" (
    "id" VARCHAR(32) NOT NULL,
    "eventId" TEXT NOT NULL,
    "tableNo" INTEGER NOT NULL,
    "seatNo" INTEGER NOT NULL,
    "registered" BOOLEAN NOT NULL DEFAULT false,
    "userId" TEXT,
    "name" VARCHAR(120) NOT NULL DEFAULT '',
    "company" VARCHAR(160) NOT NULL DEFAULT '',
    "jobTitle" VARCHAR(80) NOT NULL DEFAULT '',
    "companyDesc" VARCHAR(500) NOT NULL DEFAULT '',
    "phone" VARCHAR(30) NOT NULL DEFAULT '',
    "email" VARCHAR(160) NOT NULL DEFAULT '',
    "actaCode" VARCHAR(30) NOT NULL DEFAULT '',
    "province" VARCHAR(80) NOT NULL DEFAULT '',
    "photoKey" VARCHAR(500) NOT NULL DEFAULT '',
    "invitationSlug" VARCHAR(160),
    "registeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gala_event_seats_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "gala_event_seats_eventId_tableNo_seatNo_key" ON "gala_event_seats"("eventId", "tableNo", "seatNo");
CREATE INDEX IF NOT EXISTS "gala_event_seats_eventId_registered_idx" ON "gala_event_seats"("eventId", "registered");
CREATE INDEX IF NOT EXISTS "gala_event_seats_eventId_actaCode_idx" ON "gala_event_seats"("eventId", "actaCode");
CREATE INDEX IF NOT EXISTS "gala_event_seats_eventId_userId_idx" ON "gala_event_seats"("eventId", "userId");

-- Partial unique index: mỗi user ACTA chỉ được giữ tối đa 1 ghế cho mỗi sự kiện (chốt cứng)
CREATE UNIQUE INDEX IF NOT EXISTS "gala_event_seats_event_user_key"
  ON "gala_event_seats"("eventId", "userId")
  WHERE "userId" IS NOT NULL AND "registered" = true;

-- 3. CreateTable: gala_invitations
CREATE TABLE IF NOT EXISTS "gala_invitations" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT,
    "seatId" VARCHAR(32),
    "code" VARCHAR(30) NOT NULL DEFAULT '',
    "fullName" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "ticketCode" VARCHAR(40) NOT NULL,
    "qrToken" VARCHAR(80) NOT NULL,
    "rsvpStatus" VARCHAR(20) NOT NULL DEFAULT 'attending',
    "openedAt" TIMESTAMP(3),
    "openCount" INTEGER NOT NULL DEFAULT 0,
    "createdBy" VARCHAR(40) NOT NULL DEFAULT 'self_booking',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gala_invitations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "gala_invitations_seatId_key" ON "gala_invitations"("seatId");
CREATE UNIQUE INDEX IF NOT EXISTS "gala_invitations_ticketCode_key" ON "gala_invitations"("ticketCode");
CREATE UNIQUE INDEX IF NOT EXISTS "gala_invitations_qrToken_key" ON "gala_invitations"("qrToken");
CREATE UNIQUE INDEX IF NOT EXISTS "gala_invitations_eventId_slug_key" ON "gala_invitations"("eventId", "slug");
CREATE INDEX IF NOT EXISTS "gala_invitations_eventId_userId_idx" ON "gala_invitations"("eventId", "userId");
CREATE INDEX IF NOT EXISTS "gala_invitations_eventId_code_idx" ON "gala_invitations"("eventId", "code");

-- 4. CreateTable: gala_event_stalls
CREATE TABLE IF NOT EXISTS "gala_event_stalls" (
    "id" VARCHAR(32) NOT NULL,
    "eventId" TEXT NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "side" VARCHAR(10) NOT NULL,
    "position" INTEGER NOT NULL,
    "registered" BOOLEAN NOT NULL DEFAULT false,
    "userId" TEXT,
    "company" VARCHAR(160) NOT NULL DEFAULT '',
    "contactName" VARCHAR(120) NOT NULL DEFAULT '',
    "phone" VARCHAR(30) NOT NULL DEFAULT '',
    "email" VARCHAR(160) NOT NULL DEFAULT '',
    "website" VARCHAR(200) NOT NULL DEFAULT '',
    "description" VARCHAR(500) NOT NULL DEFAULT '',
    "registeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gala_event_stalls_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "gala_event_stalls_eventId_code_key" ON "gala_event_stalls"("eventId", "code");
CREATE UNIQUE INDEX IF NOT EXISTS "gala_event_stalls_eventId_side_position_key" ON "gala_event_stalls"("eventId", "side", "position");
CREATE INDEX IF NOT EXISTS "gala_event_stalls_eventId_registered_idx" ON "gala_event_stalls"("eventId", "registered");

-- 5. CreateTable: gala_event_stall_images
CREATE TABLE IF NOT EXISTS "gala_event_stall_images" (
    "id" TEXT NOT NULL,
    "stallId" VARCHAR(32) NOT NULL,
    "key" VARCHAR(500) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gala_event_stall_images_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "gala_event_stall_images_stallId_sortOrder_idx" ON "gala_event_stall_images"("stallId", "sortOrder");

-- 6. Foreign Keys (guarded)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_event_seats_eventId_fkey') THEN
    ALTER TABLE "gala_event_seats"
      ADD CONSTRAINT "gala_event_seats_eventId_fkey" FOREIGN KEY ("eventId") -- idempotency-ok: guarded
      REFERENCES "gala_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_invitations_eventId_fkey') THEN
    ALTER TABLE "gala_invitations"
      ADD CONSTRAINT "gala_invitations_eventId_fkey" FOREIGN KEY ("eventId") -- idempotency-ok: guarded
      REFERENCES "gala_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_invitations_seatId_fkey') THEN
    ALTER TABLE "gala_invitations"
      ADD CONSTRAINT "gala_invitations_seatId_fkey" FOREIGN KEY ("seatId") -- idempotency-ok: guarded
      REFERENCES "gala_event_seats"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_event_stalls_eventId_fkey') THEN
    ALTER TABLE "gala_event_stalls"
      ADD CONSTRAINT "gala_event_stalls_eventId_fkey" FOREIGN KEY ("eventId") -- idempotency-ok: guarded
      REFERENCES "gala_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_event_stall_images_stallId_fkey') THEN
    ALTER TABLE "gala_event_stall_images"
      ADD CONSTRAINT "gala_event_stall_images_stallId_fkey" FOREIGN KEY ("stallId") -- idempotency-ok: guarded
      REFERENCES "gala_event_stalls"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;

-- 7. Đón tiếp: ai xác nhận khách đã có mặt, lúc nào.
ALTER TABLE "gala_event_seats" ADD COLUMN IF NOT EXISTS "checkedInAt" TIMESTAMP(3);
ALTER TABLE "gala_event_seats" ADD COLUMN IF NOT EXISTS "checkedInById" TEXT;
ALTER TABLE "gala_event_seats" ADD COLUMN IF NOT EXISTS "checkedInByName" VARCHAR(120);

ALTER TABLE "gala_invitations" ADD COLUMN IF NOT EXISTS "checkedInAt" TIMESTAMP(3);
ALTER TABLE "gala_invitations" ADD COLUMN IF NOT EXISTS "checkedInById" TEXT;
ALTER TABLE "gala_invitations" ADD COLUMN IF NOT EXISTS "checkedInByName" VARCHAR(120);

CREATE INDEX IF NOT EXISTS "gala_event_seats_eventId_checkedInAt_idx"
  ON "gala_event_seats"("eventId", "checkedInAt");

-- 8. Super admin bật/tắt thư mời trên web Đại hội. Mặc định bật.
ALTER TABLE "gala_events" ADD COLUMN IF NOT EXISTS "invitationEnabled" BOOLEAN NOT NULL DEFAULT true;

-- 9. Bản sao hồ sơ ACTA của người đã đăng nhập (hội viên giữ chỗ, Super admin), lấy từ api.acta.vn.
CREATE TABLE IF NOT EXISTS "gala_acta_users" (
    "id" TEXT NOT NULL,
    "referenceId" VARCHAR(40) NOT NULL DEFAULT '',
    "fullName" VARCHAR(160) NOT NULL DEFAULT '',
    "gender" VARCHAR(20),
    "phoneNumber" VARCHAR(30),
    "email" VARCHAR(160),
    "avatarUrl" VARCHAR(500),
    "province" VARCHAR(80),
    "role" VARCHAR(40),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "gala_acta_users_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "gala_acta_users_referenceId_idx" ON "gala_acta_users"(lower("referenceId"));

-- 10. Ảnh khách và ảnh gian hàng tải lên web mới (thay kho R2 của ACTA).
CREATE TABLE IF NOT EXISTS "gala_photos" (
    "id" TEXT NOT NULL,
    "contentType" VARCHAR(60) NOT NULL,
    "data" BYTEA NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "gala_photos_pkey" PRIMARY KEY ("id")
);

-- 11. Chỉ Worker (kết nối Postgres trực tiếp) được đọc ghi; Data API không thấy schema này.
ALTER TABLE "gala_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gala_event_seats" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gala_invitations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gala_event_stalls" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gala_event_stall_images" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gala_acta_users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gala_photos" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON SCHEMA gala FROM anon, authenticated;
  END IF;
END
$$;

-- 12. Sự kiện Đại hội (giống seed gala-dai-hoi-5-12 của server).
INSERT INTO "gala_events" ("id", "slug", "title", "community", "theme", "startsAt", "endsAt", "venue", "venueShort", "address", "updatedAt")
VALUES ('gala-dai-hoi-5-12', 'dai-hoi-5-12', 'Đại tiệc 7 năm · Đại hội ACTA 2026', 'Liên minh Cộng đồng Affiliate Thực Chiến',
        'Hội tụ – Tôn vinh – Vươn tầm', '2026-12-05 08:00:00', '2026-12-05 14:00:00',
        'Trung tâm Hội nghị & Tiệc cưới Luxury Palace', 'Luxury Palace',
        '171 Đ. Nguyễn Thái Sơn, Hạnh Thông, TP. Hồ Chí Minh', CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;
