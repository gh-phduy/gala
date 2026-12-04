import type { GalaEventTableRep } from '../generated/prisma/client';

/** Phần công khai của đại diện bàn, gắn vào từng bàn trong sơ đồ khách xem. */
export interface GalaPublicTableRepDto {
  name: string;
  jobTitle: string;
  company: string;
  /** Ghế của đại diện nếu họ vẫn ngồi tại bàn này; ghế đã trống hoặc đổi bàn thì null. */
  seatId: string | null;
}

export function toPublicTableRep(
  rep: Pick<GalaEventTableRep, 'name' | 'jobTitle' | 'company' | 'seatId'>,
  liveSeatIds: ReadonlySet<string>,
): GalaPublicTableRepDto {
  return {
    name: rep.name,
    jobTitle: rep.jobTitle,
    company: rep.company,
    seatId: rep.seatId && liveSeatIds.has(rep.seatId) ? rep.seatId : null,
  };
}
