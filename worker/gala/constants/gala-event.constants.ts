import { createHash, randomBytes } from 'crypto';

export const GALA_DEFAULT_SLUG = 'dai-hoi-5-12';

/** Web Đại hội cũ, nơi khách vẫn đang đặt chỗ song song. Chỉ đọc API công khai. */
const GALA_SOURCE_ORIGIN = 'https://daihoi.apps.actapilot.com';
export const GALA_LEGACY_PHOTO_BASE = `${GALA_SOURCE_ORIGIN}/api/photo?key=`;
export const GALA_SOURCE_LAYOUT_URL = `${GALA_SOURCE_ORIGIN}/api/layout`;
export const GALA_SOURCE_TIMEOUT_MS = 15_000;
/** Dữ liệu thật khoảng 75KB; lớn hơn nhiều là có gì đó sai. */
export const GALA_SOURCE_MAX_LENGTH = 2_000_000;

/** Khách ngoài ACTA tự giữ chỗ bằng họ tên, SĐT và ảnh, không có tài khoản. */
export const GALA_GUEST_BOOKING_SOURCE = 'guest_booking';
/** Super admin gán thành viên ACTA vào ghế từ trang soát vé. */
export const GALA_ADMIN_ASSIGN_SOURCE = 'admin_assign';
/** Super admin tạo chỗ cho khách ngoài ACTA từ ảnh thư mời. */
export const GALA_ADMIN_LETTER_SOURCE = 'admin_letter';
export const GALA_GUEST_TURNSTILE_ACTION = 'gala_guest_booking';
/** Web đã thu ảnh về tối đa 1000px nên ảnh hợp lệ luôn nhỏ hơn nhiều. */
export const GALA_GUEST_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
/** Ảnh thư mời gửi cho AI đọc (trang admin thu nhỏ trước khi gửi). */
export const GALA_LETTER_MAX_BYTES = 6 * 1024 * 1024;
/** Nhỏ hơn mức này thì người soát vé không nhìn rõ mặt để đối chiếu. */
export const GALA_GUEST_PHOTO_MIN_EDGE = 240;
/** Trong khoảng này, gửi lại đúng thông tin cũ sẽ nhận lại thiệp đã cấp. */
export const GALA_GUEST_RETRY_WINDOW_MS = 10 * 60_000;

/** Web rẽ nhánh theo mã này, không theo câu chữ. */
export const GALA_GUEST_ERROR_CODES = {
  PHONE_HAS_ACCOUNT: 'GALA_PHONE_HAS_ACCOUNT',
  PHONE_ALREADY_BOOKED: 'GALA_PHONE_ALREADY_BOOKED',
  SEAT_TAKEN: 'GALA_SEAT_TAKEN',
} as const;

/** Doanh nghiệp tự đăng ký gian: tối đa 8 ảnh sản phẩm, web đã thu về JPEG nhỏ. */
export const GALA_STALL_MAX_IMAGES = 8;
export const GALA_STALL_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
/** Nhỏ hơn mức này thì ảnh sản phẩm khó xem trên sơ đồ. */
export const GALA_STALL_IMAGE_MIN_EDGE = 200;
export const GALA_STALL_TURNSTILE_ACTION = 'gala_stall_registration';

/** Web rẽ nhánh theo mã này, không theo câu chữ. */
export const GALA_STALL_ERROR_CODES = {
  STALL_TAKEN: 'GALA_STALL_TAKEN',
  ALREADY_HAS_STALL: 'GALA_ALREADY_HAS_STALL',
} as const;

/** Ghi nhận lượt mở thư khi Super admin đang tắt thư mời: trả 403 kèm mã này. */
export const GALA_INVITATION_DISABLED_CODE = 'GALA_INVITATION_DISABLED';

export const GALA_PROVINCES_34: readonly string[] = [
  'Hà Nội',
  'Hải Phòng',
  'Huế',
  'Đà Nẵng',
  'TP. Hồ Chí Minh',
  'Cần Thơ',
  'An Giang',
  'Bắc Ninh',
  'Cà Mau',
  'Cao Bằng',
  'Đắk Lắk',
  'Điện Biên',
  'Đồng Nai',
  'Đồng Tháp',
  'Gia Lai',
  'Hà Tĩnh',
  'Hưng Yên',
  'Khánh Hòa',
  'Lai Châu',
  'Lạng Sơn',
  'Lào Cai',
  'Lâm Đồng',
  'Nghệ An',
  'Ninh Bình',
  'Phú Thọ',
  'Quảng Ngãi',
  'Quảng Ninh',
  'Quảng Trị',
  'Sơn La',
  'Tây Ninh',
  'Thái Nguyên',
  'Thanh Hóa',
  'Tuyên Quang',
  'Vĩnh Long',
];

export function resolveGalaPhotoUrl(
  photoKey: string | null | undefined,
): string {
  const k = String(photoKey ?? '').trim();
  if (!k) return '';
  // Ảnh tải lên web này nằm ở /api/photos/<id>, cùng tên miền.
  if (/^(https?:|data:|blob:|\/)/i.test(k)) return k;
  return `${GALA_LEGACY_PHOTO_BASE}${encodeURIComponent(k)}`;
}

export function stripVietnameseDiacritics(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd');
}

export function buildInvitationSlug(
  fullName: string,
  actaCode: string,
  seatId: string,
): string {
  const base = stripVietnameseDiacritics(fullName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const codePart = stripVietnameseDiacritics(actaCode || seatId)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const suffix = randomBytes(3).toString('hex');
  return [base || 'khach-moi', codePart, suffix].filter(Boolean).join('-');
}

export function buildTicketCode(seatId: string): string {
  const cleanSeat = String(seatId || '')
    .replace(/[^A-Z0-9]/gi, '')
    .toUpperCase();
  return `ACTA7-${cleanSeat}`;
}

export const GALA_SEAT_ID_PATTERN = /^T\d{2}-S\d{2}$/i;
export const GALA_GUEST_KEY_PATTERN = /^[0-9a-f]{24}$/;
/** Mã gian người dùng gửi lên (A01–B20); nhận cả chữ thường, viết hoa khi dùng. */
export const GALA_STALL_ID_PATTERN = /^[AB]\d{2}$/i;

/**
 * Nhận diện khách đang ngồi ở một ghế. Đổi khi ghế sang người khác, nhưng giữ
 * nguyên khi soát vé, hoàn tác hay cấp thiệp.
 */
export function buildGalaGuestKey(seat: {
  name: string;
  phone: string;
  userId: string | null;
  actaCode: string;
  registeredAt: Date | null;
}): string {
  return createHash('sha256')
    .update(
      JSON.stringify([
        seat.name,
        seat.phone,
        seat.userId,
        seat.actaCode,
        seat.registeredAt,
      ]),
    )
    .digest('hex')
    .slice(0, 24);
}

/** Khóa advisory của sơ đồ: đổi/xóa chỗ giữ độc quyền, soát vé và cấp thiệp dùng chung. */
export function galaSeatMapLockKey(eventId: string): string {
  return `gala-seat-map:${eventId}`;
}

export function generateQrToken(): string {
  return randomBytes(20).toString('hex');
}
