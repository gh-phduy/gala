-- Ghế giữ cho người đại diện (chưa có tên khách): admin chọn người đại diện rồi
-- chọn ghế trong bàn. Có khách vào ghế thì xóa, "Khách mời của" lấy tên này.
-- Chạy lại không đổi gì.
SET LOCAL search_path TO gala;

ALTER TABLE "gala_event_seats" ADD COLUMN IF NOT EXISTS "heldFor" VARCHAR(160) NOT NULL DEFAULT '';
