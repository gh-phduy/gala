-- "Khách mời của …": người giới thiệu khách, đọc từ thư mời hoặc Ban tổ chức điền ở /admin.
-- Chạy lại không đổi gì.
SET LOCAL search_path TO gala;

ALTER TABLE "gala_event_seats" ADD COLUMN IF NOT EXISTS "invitedBy" VARCHAR(160) NOT NULL DEFAULT '';
