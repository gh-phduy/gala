import type { PrismaClient } from '../generated/prisma/client';
import type { ActaApi } from '../acta/acta-api';
import type { GalaEventService } from './services/gala-event.service';

/** Mỗi yêu cầu chỉ hỏi api.acta.vn bấy nhiêu mã (tối đa 2 lần hỏi mỗi mã), để không vượt giới hạn gọi ra ngoài của Worker. */
export const GALA_ACTA_PHONE_BATCH = 15;

export interface GalaActaPhoneResult {
  /** Số khách có mã VN mà chưa có SĐT, đã hỏi ACTA lần này. */
  checked: number;
  /** Số khách lấy được SĐT. */
  found: number;
  /** Còn bao nhiêu khách có mã VN chưa có SĐT (chưa hỏi hoặc ACTA không có). */
  remaining: number;
}

/**
 * Khách có mã VN mà chưa có SĐT: hỏi api.acta.vn theo mã (bằng token Super
 * admin), lưu tài khoản vào bản sao gala_acta_users. SĐT trên vé đọc từ bản
 * sao này theo mã VN (resolveTicketPhones), nên không ghi đè cột phone của ghế.
 */
export async function fillGalaActaPhones(args: {
  prisma: PrismaClient;
  acta: ActaApi;
  galaEvent: GalaEventService;
  adminToken: string;
  eventId: string;
  seatId?: string;
  /** Bỏ qua bấy nhiêu khách đầu danh sách (đã hỏi mà ACTA không có số). */
  skip?: number;
}): Promise<GalaActaPhoneResult> {
  const { prisma, acta, galaEvent, adminToken, eventId, seatId } = args;
  const skip = Math.max(0, Math.floor(args.skip ?? 0));
  const select = {
    id: true,
    phone: true,
    userId: true,
    actaCode: true,
  } as const;
  const seats = await prisma.galaEventSeat.findMany({
    where: {
      eventId,
      registered: true,
      phone: '',
      actaCode: { not: '' },
      ...(seatId ? { id: seatId } : {}),
    },
    select,
    orderBy: [{ tableNo: 'asc' }, { seatNo: 'asc' }],
  });
  const before = await galaEvent.resolveTicketPhones(prisma, seats);
  const missing = seats.filter((seat) => !before.get(seat.id));
  const batch = missing.slice(skip, skip + GALA_ACTA_PHONE_BATCH);

  for (const seat of batch) {
    try {
      await acta.syncMembers(adminToken, seat.actaCode);
      // Tìm theo "VN-20209" không ra thì thử phần số ("20209"); mã khớp đúng
      // mới được dùng (resolveTicketPhones so cả mã).
      const known = await prisma.actaUser.findFirst({
        where: { referenceId: { equals: seat.actaCode, mode: 'insensitive' } },
        select: { id: true },
      });
      const digits = seat.actaCode.replace(/\D/g, '');
      if (!known && digits) await acta.syncMembers(adminToken, digits);
    } catch (error: unknown) {
      // Một mã lỗi (mạng, không tìm thấy) thì bỏ qua, hỏi tiếp mã khác.
      console.warn(
        `Không lấy được thành viên ${seat.actaCode} từ ACTA: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  const after = await galaEvent.resolveTicketPhones(prisma, missing);
  const found = batch.filter((seat) => after.get(seat.id)).length;
  const remaining = missing.filter((seat) => !after.get(seat.id)).length;
  return { checked: batch.length, found, remaining };
}
