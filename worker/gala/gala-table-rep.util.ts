import type { GalaEventTableRep } from '../generated/prisma/client';

/** Phần công khai của đại diện bàn, gắn vào từng bàn trong sơ đồ khách xem. */
export interface GalaPublicTableRepDto {
  name: string;
  jobTitle: string;
  company: string;
  actaCode: string;
  photoUrl: string;
  /** Ghi chú bàn công khai (hiện khi rê chuột vào bàn). */
  label: string;
  /** Ghế của đại diện nếu họ đang ngồi tại chính bàn này; không thì null. */
  seatId: string | null;
}

type RepFields = Pick<
  GalaEventTableRep,
  | 'name'
  | 'jobTitle'
  | 'company'
  | 'seatId'
  | 'userId'
  | 'actaCode'
  | 'photoUrl'
  | 'label'
>;

interface TableSeat {
  id: string;
  registered: boolean;
  userId?: string | null;
  actaCode: string;
}

const sameCode = (a: string, b: string) =>
  Boolean(a) && Boolean(b) && a.trim().toUpperCase() === b.trim().toUpperCase();

/**
 * Ghế của đại diện tại bàn: ghế đã gắn (nếu vẫn có khách), không thì ghế có
 * cùng thành viên (userId hoặc mã VN). Đại diện ngồi bàn khác thì null.
 */
export function findRepSeatId(
  rep: RepFields,
  seats: TableSeat[],
): string | null {
  const taken = seats.filter((seat) => seat.registered);
  if (rep.seatId && taken.some((seat) => seat.id === rep.seatId))
    return rep.seatId;
  const match = taken.find(
    (seat) =>
      (rep.userId && seat.userId === rep.userId) ||
      sameCode(rep.actaCode, seat.actaCode),
  );
  return match?.id ?? null;
}

export function toPublicTableRep(
  rep: RepFields,
  seats: TableSeat[],
): GalaPublicTableRepDto {
  return {
    name: rep.name,
    jobTitle: rep.jobTitle,
    company: rep.company,
    actaCode: rep.actaCode,
    photoUrl: rep.photoUrl,
    label: rep.label,
    seatId: findRepSeatId(rep, seats),
  };
}
