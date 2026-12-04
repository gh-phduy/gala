/**
 * Mặt bằng sảnh Cattleya, đo từ bản vẽ "LAYOUT CÔNG TY CATTLEYA 05/12/2026"
 * (40 gian hàng + 42 bàn tròn). Mọi toạ độ tính bằng point của trang PDF; sơ đồ
 * khách đặt từng món theo phần trăm của khung GALA_PLAN nên giữ đúng vị trí.
 *
 * Bàn: 6 dãy dọc so le, mỗi dãy 7 bàn, lối đi giữa. Đánh số theo hàng ngang từ
 * sân khấu xuống, trái sang phải: hàng đầu 01–06, hàng cuối 37–42. Dãy 2 và 5
 * lùi xuống nửa bàn như bản vẽ.
 *
 * Gian hàng giữ nguyên mã A01–A20, B01–B20 (doanh nghiệp đã đăng ký theo mã):
 * - A01–A11 dọc tường trái, từ trên xuống (khoảng trống cửa hông sau A07);
 * - A12–A16 tường cuối, nửa trái, từ góc trái vào cửa chính;
 * - B01–B14 dọc tường phải, từ trên xuống;
 * - B15–B19 tường cuối, nửa phải, từ góc phải vào cửa chính;
 * - A17–A20 và B20 ngoài sảnh đón, cạnh quầy teabreak.
 */

export interface GalaBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Khung toàn bộ bản vẽ: hội trường, foyer và sảnh đón. */
export const GALA_PLAN: GalaBox = { x0: 62, y0: 250, x1: 1200, y1: 1627 };

/** Khung mặc định: hội trường, cửa hông và cửa chính, không có sảnh đón. */
export const GALA_PLAN_HALL: GalaBox = { x0: 112, y0: 250, x1: 1026, y1: 1336 };

export function galaPlanRatio(frame: GalaBox = GALA_PLAN): string {
  return `${(frame.x1 - frame.x0).toFixed(1)} / ${(frame.y1 - frame.y0).toFixed(1)}`;
}

/** Món nằm trọn trong khung đang xem. Viền toà nhà luôn vẽ, để thấy tường. */
export function galaFixtureShown(
  fixture: GalaFixture,
  frame: GalaBox,
): boolean {
  return (
    fixture.kind === 'building' ||
    (fixture.x0 >= frame.x0 &&
      fixture.x1 <= frame.x1 &&
      fixture.y0 >= frame.y0 &&
      fixture.y1 <= frame.y1)
  );
}

/** Vị trí theo phần trăm khung sơ đồ, dùng thẳng làm style. */
export function galaPlace(box: GalaBox, frame: GalaBox = GALA_PLAN) {
  const w = frame.x1 - frame.x0;
  const h = frame.y1 - frame.y0;
  return {
    left: `${(((box.x0 - frame.x0) / w) * 100).toFixed(3)}%`,
    top: `${(((box.y0 - frame.y0) / h) * 100).toFixed(3)}%`,
    width: `${(((box.x1 - box.x0) / w) * 100).toFixed(3)}%`,
    height: `${(((box.y1 - box.y0) / h) * 100).toFixed(3)}%`,
  };
}

// ── Bàn ───────────────────────────────────────────────────────────────────

export const GALA_TABLE_COLUMNS = 6;
/** Tâm 6 dãy bàn trên bản vẽ. */
const TABLE_COLUMN_X = [351.5, 431.85, 514.65, 618.65, 702.35, 784];
/** Dãy lùi nửa bàn (đếm từ 0). */
const STAGGERED_COLUMNS = new Set([1, 4]);
const FIRST_ROW_Y = 511.65;
const STAGGERED_FIRST_ROW_Y = 557.85;
const ROW_PITCH = 91.9;
/** Ô bàn kể cả ghế. Mặt bàn trên bản vẽ rộng 44,5 pt, bằng 48% ô. */
const TABLE_BOX = 86;

export function galaTableBox(tableNo: number): GalaBox {
  const index = Math.max(0, tableNo - 1);
  const col = index % GALA_TABLE_COLUMNS;
  const row = Math.floor(index / GALA_TABLE_COLUMNS);
  const cx = TABLE_COLUMN_X[col];
  const cy =
    (STAGGERED_COLUMNS.has(col) ? STAGGERED_FIRST_ROW_Y : FIRST_ROW_Y) +
    row * ROW_PITCH;
  const r = TABLE_BOX / 2;
  return { x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r };
}

// ── Gian hàng ─────────────────────────────────────────────────────────────

export type GalaStallZone =
  'left' | 'right' | 'bottom-left' | 'bottom-right' | 'lobby';

/** Ô gian hàng: bàn trưng bày và hai ghế. */
const vertical = (x0: number, ys: number[]) =>
  ys.map((y0) => ({ x0, y0, x1: x0 + 27.3, y1: y0 + 51.3 }));
const horizontal = (y0: number, xs: number[]) =>
  xs.map((x0) => ({ x0, y0, x1: x0 + 51.3, y1: y0 + 27.7 }));

export const GALA_STALL_SLOTS: Record<GalaStallZone, GalaBox[]> = {
  left: vertical(
    156.3,
    [387, 452, 517, 582, 647, 712, 777, 901, 966, 1031, 1096],
  ),
  right: vertical(
    951.7,
    [341, 406, 471, 536, 601, 666, 731, 797, 862, 927, 992, 1057, 1122, 1187],
  ),
  'bottom-left': horizontal(1238.3, [209.7, 275.3, 340.7, 406.3, 471.7]),
  'bottom-right': horizontal(1238.3, [612, 677.3, 742.7, 808.3, 874.3]),
  lobby: horizontal(1577.3, [474.3, 541.3, 608.3, 675.7, 742.7]),
};

/** Phía của ô gian hàng có bàn trưng bày (quay vào hội trường); phía còn lại là hai ghế. */
export const GALA_STALL_WALL: Record<GalaStallZone, 'left' | 'right' | 'top'> =
  {
    left: 'right',
    right: 'left',
    'bottom-left': 'top',
    'bottom-right': 'top',
    lobby: 'top',
  };

export interface GalaStallPlace {
  zone: GalaStallZone;
  /** Thứ tự trong khu, từ 1 (trên xuống hoặc trái sang phải). */
  order: number;
}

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
      // B15 ở góc phải, B19 sát cửa chính: trái sang phải là B19 → B15.
      if (n >= 15 && n <= 19) return { zone: 'bottom-right', order: 20 - n };
      if (n === 20) return { zone: 'lobby', order: 5 };
    }
  }
  // Mã ngoài bản vẽ: không có chỗ trên mặt bằng, xếp riêng bên dưới.
  return {
    zone: stall.side === 'right' ? 'right' : 'left',
    order: 100 + stall.position,
  };
}

/** Ô trên bản vẽ của gian hàng, hoặc null nếu mã không có trên bản vẽ. */
export function galaStallBox(stall: {
  code: string;
  side: string;
  position: number;
}): { box: GalaBox; zone: GalaStallZone } | null {
  const { zone, order } = galaStallPlace(stall);
  const box = GALA_STALL_SLOTS[zone][order - 1];
  return box ? { box, zone } : null;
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

// ── Các món cố định trên bản vẽ ───────────────────────────────────────────

export type GalaFixtureKind =
  | 'building'
  | 'hall'
  | 'room'
  | 'wc'
  | 'lift'
  | 'spiral'
  | 'spiral-room'
  | 'led'
  | 'stage'
  | 'step'
  | 'av'
  | 'bar'
  | 'bar-label'
  | 'pillar'
  | 'cabinet'
  | 'ccdc'
  | 'door-left'
  | 'door-right'
  | 'door-main'
  | 'backdrop'
  | 'reception'
  | 'teabreak'
  | 'dressing'
  | 'cocktail'
  | 'label'
  | 'label-vertical';

export interface GalaFixture extends GalaBox {
  kind: GalaFixtureKind;
  label?: string;
  note?: string;
  /** Chú thích khi rê chuột, thay cho chú thích chung của loại. */
  tip?: string;
}

/** Chú thích chung theo loại; loại không có ở đây thì không hiện chú thích. */
const FIXTURE_TIPS: Partial<Record<GalaFixtureKind, string>> = {
  pillar: 'Cột hội trường',
  ccdc: 'Tủ CCDC (tủ công cụ dụng cụ)',
  cabinet: 'Quầy phụ kê sát cột',
  'door-left': 'Cửa hông',
  'door-right': 'Cửa ra Foyer',
  'door-main': 'Cửa chính vào hội trường',
  step: 'Bậc lên sân khấu',
  bar: 'Quầy bar',
  'bar-label': 'Quầy bar',
  led: 'Màn hình LED',
  stage: 'Sân khấu 9,6m × 3,6m',
  av: 'Bàn kỹ thuật âm thanh, ánh sáng, LED (AV)',
  backdrop: 'Backdrop chụp ảnh 7,4m × 3m',
  reception: 'Bàn lễ tân đón khách',
  teabreak: 'Quầy teabreak',
  cocktail: 'Bàn tròn nhỏ ở sảnh',
  wc: 'Nhà vệ sinh',
  lift: 'Thang máy',
  spiral: 'Thang xoắn',
  dressing: 'Phòng thay đồ',
};

export function galaFixtureTip(fixture: GalaFixture): string | undefined {
  if (fixture.tip) return fixture.tip;
  if (fixture.kind === 'led' && fixture.label) {
    return `Màn ${fixture.label}${fixture.note ? ` ${fixture.note}` : ''}`;
  }
  return FIXTURE_TIPS[fixture.kind];
}

const box = (
  kind: GalaFixtureKind,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  label?: string,
  note?: string,
  tip?: string,
): GalaFixture => ({ kind, x0, y0, x1, y1, label, note, tip });

const circle = (kind: GalaFixtureKind, cx: number, cy: number, d: number) =>
  box(kind, cx - d / 2, cy - d / 2, cx + d / 2, cy + d / 2);

export const GALA_FIXTURES: GalaFixture[] = [
  // Toà nhà, hội trường và các phòng quanh sảnh đón.
  box('building', 142.7, 259, 1192, 1619),
  box('hall', 142.7, 259, 993, 1280),
  box('spiral-room', 993, 1461, 1192, 1619),
  box('spiral', 1019, 1462, 1170, 1618, 'Thang xoắn'),
  box('wc', 143, 1280.3, 242, 1454.3, 'WC'),
  box('wc', 243, 1280.3, 343, 1454.3, 'WC'),
  box('room', 343, 1280.3, 466.7, 1364.3),
  box('lift', 345.7, 1364.3, 405, 1454.3, 'TM'),
  box('lift', 405.7, 1364.3, 465, 1454.3, 'TM'),
  box('room', 183, 1526, 344.3, 1619),
  box('lift', 345, 1528, 404.3, 1618.3, 'TM'),
  box('lift', 405, 1528, 464.3, 1618.3, 'TM'),
  box(
    'label-vertical',
    142.7,
    1526,
    183,
    1619,
    'Exit',
    undefined,
    'Lối thoát hiểm',
  ),
  box('dressing', 70.3, 1231.3, 142, 1279, 'Phòng thay đồ'),
  box(
    'label-vertical',
    1130,
    700,
    1192,
    920,
    'Foyer',
    undefined,
    'Foyer, hành lang ngoài hội trường',
  ),
  box('label', 690, 1436, 830, 1470, 'Sảnh đón'),

  // Phía sân khấu.
  box('led', 269, 260, 381.3, 287, 'LED cánh', '4m × 3m'),
  box('led', 425, 260, 707.7, 287.3, 'LED chính', '10m × 3m'),
  box('led', 751, 260, 863.7, 287, 'LED cánh', '4m × 3m'),
  box('step', 413.7, 330.7, 430.7, 360.7),
  box('step', 702, 331, 719, 361),
  box('step', 536, 389.3, 597.7, 409.3),
  box('stage', 430.7, 288.3, 702, 389.3, 'Sân khấu', '9,6m × 3,6m'),
  box('av', 703, 288.7, 736.7, 330.3, 'AV LED'),
  box('bar', 231.3, 276.3, 243.7, 326.7),
  box('bar', 180.3, 314.3, 243.7, 326.3),
  box('bar-label', 180.3, 280, 231.3, 312, 'Bar'),
  box('bar', 894.7, 276.3, 906.7, 326.7),
  box('bar', 894.7, 314.3, 957.7, 326.3),
  box('bar-label', 906.7, 280, 957.7, 312, 'Bar'),

  // Cột, tủ dụng cụ và vách cạnh cột.
  circle('pillar', 837, 419, 25.7),
  circle('pillar', 837, 593, 25.7),
  circle('pillar', 837, 767, 25.7),
  circle('pillar', 837, 940, 25.7),
  circle('pillar', 837, 1113.5, 25.7),
  circle('pillar', 300.5, 769, 25.7),
  circle('pillar', 621.5, 1447.7, 28.5),
  circle('pillar', 992.7, 1447.7, 28.5),
  box('cabinet', 850, 552.3, 862, 602.7),
  box('cabinet', 274.3, 704, 286.3, 833.7),
  box('cabinet', 850, 915.3, 862, 965.7),
  box('ccdc', 851, 405, 867, 432.7, 'Tủ CCDC'),
  box('ccdc', 270.3, 755.3, 286.7, 783, 'Tủ CCDC'),
  box('ccdc', 851, 1099.7, 867, 1127.3, 'Tủ CCDC'),

  // Cửa.
  box('door-left', 120.7, 334.7, 142, 379.3),
  box('door-left', 120.7, 658.7, 142, 703),
  box('door-left', 120.7, 836.3, 142, 881),
  box('door-left', 120.7, 1165.7, 142, 1210.3),
  box('door-right', 993, 493.7, 1018.3, 552.3),
  box('door-right', 993, 995.7, 1018.3, 1054.3),
  box('door-main', 537.7, 1280.7, 596.3, 1308.3),
  box(
    'label',
    500,
    1310,
    634,
    1332,
    'Cửa chính',
    undefined,
    'Cửa chính vào hội trường',
  ),

  // Sảnh đón.
  box('backdrop', 687.7, 1286, 896.7, 1299.3, 'Backdrop', '7,4m × 3m'),
  box('reception', 469, 1338, 509, 1438, 'Bàn lễ tân'),
  box('teabreak', 823, 1579, 925.3, 1604.7, 'Quầy teabreak'),
  ...[1253, 1292.3, 1332, 1371.3, 1410.7].map((y) =>
    circle('cocktail', 1157.8, y + 8.2, 16.3),
  ),
  ...[1469, 1508.3, 1547.7].map((y) =>
    circle('cocktail', 962.8, y + 8.2, 16.3),
  ),
];

/**
 * Ô của bàn trên lưới 6 dãy (đếm từ 0): `row` là hàng của bàn, `staggered` là
 * dãy lùi nửa bàn. Trang quản lý dùng để xếp thẻ bàn giống mặt bằng.
 */
export function galaTableGridCell(tableNo: number): {
  col: number;
  row: number;
  staggered: boolean;
} {
  const index = Math.max(0, tableNo - 1);
  const col = index % GALA_TABLE_COLUMNS;
  return {
    col,
    row: Math.floor(index / GALA_TABLE_COLUMNS),
    staggered: STAGGERED_COLUMNS.has(col),
  };
}
