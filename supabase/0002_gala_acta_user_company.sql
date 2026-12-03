-- Tên doanh nghiệp của thành viên ACTA (Super admin gán chỗ điền sẵn vào ghế).
ALTER TABLE gala."gala_acta_users" ADD COLUMN IF NOT EXISTS "company" VARCHAR(160);
