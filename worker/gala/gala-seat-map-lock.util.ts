import { Prisma } from '../generated/prisma/client';
import { galaSeatMapLockKey } from './constants/gala-event.constants';

/**
 * Khóa chung của sơ đồ cho soát vé và cấp thiệp: chờ đổi, xóa, gán chỗ và đồng
 * bộ đang chạy xong, rồi giữ sơ đồ tới hết giao dịch để không đọc ghế của khách
 * này rồi ghi lên khách khác. Gọi trước khi đọc ghế.
 */
export async function holdGalaSeatMap(
  tx: Prisma.TransactionClient,
  eventId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtext(${galaSeatMapLockKey(eventId)}))`;
}

/**
 * Khóa độc quyền cho đổi, xóa, gán chỗ và đồng bộ: chờ các giao dịch giữ khóa
 * chung xong, rồi khóa từng ghế (theo thứ tự id) để khách đang tự đặt chỗ phải
 * chờ. Không truyền `seatIds` là khóa mọi ghế của sự kiện.
 */
export async function lockGalaSeatMap(
  tx: Prisma.TransactionClient,
  eventId: string,
  seatIds?: string[],
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${galaSeatMapLockKey(eventId)}))`;
  const onlySeats = seatIds
    ? Prisma.sql`AND "id" IN (${Prisma.join(seatIds)})`
    : Prisma.empty;
  await tx.$queryRaw`
    SELECT "id" FROM gala."gala_event_seats"
    WHERE "eventId" = ${eventId} ${onlySeats}
    ORDER BY "id"
    FOR UPDATE
  `;
}
