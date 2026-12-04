-- Ghi chú bàn hiện công khai trên sơ đồ (rê chuột vào bàn), ví dụ "Tâm Trí Việt".
-- Khác cột "note" (chỉ Ban tổ chức thấy). Chạy lại không đổi gì.
SET LOCAL search_path TO gala;

ALTER TABLE "gala_event_table_reps" ADD COLUMN IF NOT EXISTS "label" VARCHAR(120) NOT NULL DEFAULT '';
