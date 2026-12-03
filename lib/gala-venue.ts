/**
 * Mặt bằng sảnh Cattleya (bản vẽ "LAYOUT CÔNG TY CATTLEYA 05/12/2026",
 * 40 gian hàng + 42 bàn tròn). Mọi vị trí trên sơ đồ khách lấy từ đây.
 *
 * Bàn: 6 dãy dọc so le, mỗi dãy 7 bàn, lối đi 1 m ở giữa. Đánh số theo hàng
 * ngang từ sân khấu xuống, trái sang phải: hàng đầu là bàn 01–06, hàng cuối
 * 37–42. Dãy 2 và dãy 5 lùi xuống nửa bàn như bản vẽ.
 *
 * Gian hàng giữ nguyên mã A01–A20, B01–B20 (doanh nghiệp đã đăng ký theo mã):
 * - A01–A11 dọc tường trái, từ trên xuống (A08 bắt đầu sau khoảng trống cửa hông);
 * - A12–A16 tường cuối, nửa trái, từ trái sang cửa chính;
 * - B01–B14 dọc tường phải, từ trên xuống;
 * - B15–B19 tường cuối, nửa phải, từ góc phải vào cửa chính;
 * - A17–A20 và B20 ngoài sảnh đón, trước quầy teabreak.
 */

export const GALA_TABLE_COLUMNS = 6;
/** Dãy lùi nửa bàn (đếm từ 0). */
const STAGGERED_COLUMNS = new Set([1, 4]);

export interface GalaTableSlot {
  /** Cột lưới CSS: 3 dãy trái, cột lối đi, 3 dãy phải. */
  column: number;
  /** Hàng lưới CSS bắt đầu; mỗi bàn chiếm 2 nửa hàng. */
  row: number;
}

export function galaTableSlot(tableNo: number): GalaTableSlot {
  const index = Math.max(0, tableNo - 1);
  const col = index % GALA_TABLE_COLUMNS;
  const line = Math.floor(index / GALA_TABLE_COLUMNS);
  return {
    column: col < 3 ? col + 1 : col + 2,
    row: line * 2 + 1 + (STAGGERED_COLUMNS.has(col) ? 1 : 0),
  };
}

/** Số nửa hàng cần cho số bàn lớn nhất (dãy lùi cần thêm một nửa hàng). */
export function galaTableHalfRows(maxTableNo: number): number {
  const lines = Math.max(1, Math.ceil(maxTableNo / GALA_TABLE_COLUMNS));
  return lines * 2 + 1;
}

export type GalaStallZone = 'left' | 'right' | 'bottom-left' | 'bottom-right' | 'lobby';

export interface GalaStallPlace {
  zone: GalaStallZone;
  /** Thứ tự hiển thị trong khu (trên xuống hoặc trái sang phải). */
  order: number;
}

/** Tường trái có khoảng trống cửa hông sau gian thứ 7, như bản vẽ. */
export const GALA_LEFT_WALL_DOOR_AFTER = 7;

export function galaStallPlace(stall: {
  code: string;
  side: string;
  position: number;
}): GalaStallPlace {
  const match = /^([AB])(\d{1,3})$/i.exec(stall.code.trim());
  if (match) {
    const row = match[1].toUpperCase();
    const n = Number(match[2]);
    if (row === 'A') {
      if (n >= 1 && n <= 11) return { zone: 'left', order: n };
      if (n >= 12 && n <= 16) return { zone: 'bottom-left', order: n - 11 };
      if (n >= 17 && n <= 20) return { zone: 'lobby', order: n - 16 };
    } else {
      if (n >= 1 && n <= 14) return { zone: 'right', order: n };
      // B15 ở góc phải, B19 sát cửa chính: hiển thị trái sang phải là B19 → B15.
      if (n >= 15 && n <= 19) return { zone: 'bottom-right', order: 20 - n };
      if (n === 20) return { zone: 'lobby', order: 5 };
    }
  }
  // Mã ngoài bản vẽ: xếp cuối tường theo cánh cũ.
  return {
    zone: stall.side === 'right' ? 'right' : 'left',
    order: 100 + stall.position,
  };
}

export function groupGalaStalls<T extends { code: string; side: string; position: number }>(
  stalls: T[],
): Record<GalaStallZone, T[]> {
  const groups: Record<GalaStallZone, Array<{ stall: T; order: number }>> = {
    left: [],
    right: [],
    'bottom-left': [],
    'bottom-right': [],
    lobby: [],
  };
  for (const stall of stalls) {
    const place = galaStallPlace(stall);
    groups[place.zone].push({ stall, order: place.order });
  }
  const sorted = {} as Record<GalaStallZone, T[]>;
  for (const zone of Object.keys(groups) as GalaStallZone[]) {
    sorted[zone] = groups[zone].sort((a, b) => a.order - b.order).map((g) => g.stall);
  }
  return sorted;
}

const ZONE_LABELS: Record<GalaStallZone, string> = {
  left: 'Dọc tường trái',
  right: 'Dọc tường phải',
  'bottom-left': 'Tường cuối, bên trái cửa chính',
  'bottom-right': 'Tường cuối, bên phải cửa chính',
  lobby: 'Sảnh đón, ngoài cửa chính',
};

export function galaStallPlaceLabel(stall: {
  code: string;
  side: string;
  position: number;
}): string {
  return ZONE_LABELS[galaStallPlace(stall).zone];
}
