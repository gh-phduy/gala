/**
 * Supabase (Supavisor, Session pooler) cắt kết nối khi một câu lệnh mang quá
 * nhiều tham số: 5.000 vẫn chạy, 8.000 thì đứt. `createMany` của Prisma gửi đủ
 * mọi cột cho từng dòng (ghế có 21 cột), nên ghi 400 ghế một lần là vượt.
 * Chia thành từng đợt nhỏ, vẫn trong cùng giao dịch.
 */
export const GALA_BATCH_ROWS = 100;

export function chunkRows<T>(rows: T[], size = GALA_BATCH_ROWS): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < rows.length; i += size) chunks.push(rows.slice(i, i + size));
  return chunks;
}
