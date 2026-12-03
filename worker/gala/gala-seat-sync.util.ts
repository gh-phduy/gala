import { ActaUser as User, GalaEventSeat, GalaInvitation } from '../generated/prisma/client';
import { createHash } from 'crypto';
import { buildGalaGuestKey } from './constants/gala-event.constants';
import { isSameGalaName as sameName } from './gala-member.util';

/** Khóa ảnh do web Đại hội cấp. Ảnh đặt trên web mình luôn là URL đầy đủ. */
const SOURCE_PHOTO_KEY = /^photos\/[\w.-]+$/;

export interface GalaSourceSeat {
  id: string;
  tableNo: number;
  seatNo: number;
  registered: boolean;
  name: string;
  company: string;
  jobTitle: string;
  actaCode: string;
  province: string;
  photoKey: string;
}

export type GalaSyncLocalSeat = GalaEventSeat & {
  invitation: Pick<GalaInvitation, 'id' | 'userId' | 'code'> | null;
};

export type GalaSyncAccount = Pick<
  User,
  'id' | 'referenceId' | 'fullName' | 'phoneNumber' | 'email'
>;

type GuestFields = Pick<
  GalaEventSeat,
  | 'name'
  | 'company'
  | 'jobTitle'
  | 'actaCode'
  | 'province'
  | 'photoKey'
  | 'phone'
  | 'email'
  | 'userId'
>;

export type GalaSyncUpdateData = Partial<Omit<GuestFields, 'name'>>;

interface SeatRef {
  seatId: string;
  tableNo: number;
  seatNo: number;
  fullName: string;
}

export interface GalaSyncNewGuest extends SeatRef {
  data: GuestFields;
  /** Có thể là cùng một người đã có chỗ. Super admin phải tự chọn mới thêm. */
  possibleDuplicate: SeatRef | null;
}

export interface GalaSyncUpdate extends SeatRef {
  guestKey: string;
  data: GalaSyncUpdateData;
}

/**
 * Các trường hợp chỉ báo, không tự sửa:
 * - SEAT_TAKEN: ghế này bên mình đang là khách khác (`other`).
 * - ALREADY_SEATED: khách này bên mình đang ngồi ghế khác (`other`).
 * - REMOVED_AT_SOURCE: khách lấy từ web Đại hội nhưng bên đó không còn.
 * - ACCOUNT_NAME_MISMATCH: mã ACTA đúng nhưng tên tài khoản (`accountName`) khác.
 */
export interface GalaSyncReview extends SeatRef {
  reason:
    | 'SEAT_TAKEN'
    | 'ALREADY_SEATED'
    | 'REMOVED_AT_SOURCE'
    | 'ACCOUNT_NAME_MISMATCH';
  other: SeatRef | null;
  accountName: string | null;
}

export interface GalaSeatSyncPlan {
  /** Đổi khi bất kỳ thứ gì sẽ được ghi thay đổi. */
  previewKey: string;
  newSeats: GalaSourceSeat[];
  newGuests: GalaSyncNewGuest[];
  updates: GalaSyncUpdate[];
  reviews: GalaSyncReview[];
  unchanged: number;
  /** Mọi khách sau khi đồng bộ, để biết ai vẫn thiếu số điện thoại. */
  seatsAfter: Array<
    Pick<GalaEventSeat, 'id' | 'phone' | 'userId' | 'actaCode'>
  >;
}

function readText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  // Postgres không nhận ký tự NUL; các ký tự điều khiển khác cũng vô nghĩa ở đây.
  // eslint-disable-next-line no-control-regex
  return value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIndex(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 99;
}

/**
 * Đọc dữ liệu từ web Đại hội. Sai cấu trúc ở bất kỳ ghế nào thì ném lỗi, để
 * không đồng bộ từ một bản dữ liệu thiếu.
 */
export function parseGalaSource(payload: unknown): GalaSourceSeat[] {
  const tables = isRecord(payload) ? payload.tables : null;
  if (!Array.isArray(tables)) throw new Error('thiếu danh sách bàn');

  const seats = new Map<string, GalaSourceSeat>();
  for (const table of tables as unknown[]) {
    if (!isRecord(table) || !isIndex(table.no) || !Array.isArray(table.seats)) {
      throw new Error('bàn không hợp lệ');
    }
    for (const seat of table.seats as unknown[]) {
      if (
        !isRecord(seat) ||
        !isIndex(seat.no) ||
        typeof seat.registered !== 'boolean'
      ) {
        throw new Error(`ghế không hợp lệ ở bàn ${table.no}`);
      }
      const id = `T${String(table.no).padStart(2, '0')}-S${String(seat.no).padStart(2, '0')}`;
      const name = readText(seat.name, 120);
      if (seat.id !== id || seats.has(id)) {
        throw new Error(`mã ghế không hợp lệ: ${id}`);
      }
      if (seat.registered && !name) throw new Error(`ghế ${id} thiếu tên`);

      const photoKey = readText(seat.photoKey, 500);
      seats.set(id, {
        id,
        tableNo: table.no,
        seatNo: seat.no,
        registered: seat.registered,
        name,
        company: readText(seat.company, 160),
        jobTitle: readText(seat.jobTitle, 80),
        actaCode: readText(seat.actaCode, 30).toUpperCase(),
        province: readText(seat.province, 80),
        // Không nhận URL lạ: khóa này sẽ thành địa chỉ ảnh trên web công khai.
        photoKey: SOURCE_PHOTO_KEY.test(photoKey) ? photoKey : '',
      });
    }
  }

  const result = [...seats.values()];
  if (!result.some((seat) => seat.registered)) {
    throw new Error('không có khách nào');
  }
  return result;
}

type Identity = Pick<GalaEventSeat, 'name' | 'actaCode' | 'photoKey'>;

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

/** `null` khi một bên không có mã nên không so được. */
function sameCode(a: Identity, b: Identity): boolean | null {
  const codeA = normalizeCode(a.actaCode);
  const codeB = normalizeCode(b.actaCode);
  return codeA && codeB ? codeA === codeB : null;
}

function samePhoto(a: Identity, b: Identity): boolean {
  return a.photoKey !== '' && a.photoKey === b.photoKey;
}

/**
 * Chỉ nghi trùng khi cùng mã VN và cùng tên. Cùng mã khác tên là người đi cùng
 * được đặt chung mã; trùng tên mà thiếu hay khác mã là hai người khác nhau.
 */
function isPossibleDuplicate(a: Identity, b: Identity): boolean {
  return sameCode(a, b) === true && sameName(a.name, b.name);
}

function seatRef(
  seat: Pick<GalaEventSeat, 'id' | 'tableNo' | 'seatNo' | 'name'>,
): SeatRef {
  return {
    seatId: seat.id,
    tableNo: seat.tableNo,
    seatNo: seat.seatNo,
    fullName: seat.name,
  };
}

/**
 * So sơ đồ của web Đại hội với sơ đồ bên mình và tài khoản ACTA, rồi liệt kê
 * những gì sẽ ghi. Không tự ghi gì. Nguyên tắc:
 * - Không ghi đè hay xóa khách: hai web cùng nhận đặt chỗ, và Super admin có thể
 *   đã đổi chỗ bên mình.
 * - Với khách lấy từ web Đại hội, chỉ điền ô còn trống. Riêng ảnh đi theo web đó.
 * - Một mã ACTA có thể giữ chỗ cho nhiều người, nên chỉ lấy thông tin tài khoản
 *   khi cả mã và tên đều khớp.
 */
export function planGalaSeatSync(
  source: GalaSourceSeat[],
  local: GalaSyncLocalSeat[],
  accounts: GalaSyncAccount[],
): GalaSeatSyncPlan {
  const localById = new Map(local.map((seat) => [seat.id, seat]));
  const localGuests = local.filter((seat) => seat.registered);
  const sourceGuests = source.filter((seat) => seat.registered);
  // Mã chỉ khác nhau chữ hoa/thường thì không biết là ai nên bỏ qua.
  const accountByCode = new Map<string, GalaSyncAccount | null>();
  for (const account of accounts) {
    const code = normalizeCode(account.referenceId);
    accountByCode.set(code, accountByCode.has(code) ? null : account);
  }

  const sourceCodeCount = new Map<string, number>();
  for (const { actaCode } of sourceGuests) {
    if (!actaCode) continue;
    sourceCodeCount.set(actaCode, (sourceCodeCount.get(actaCode) ?? 0) + 1);
  }

  // 1. Cùng người, cùng ghế.
  const unmatched = new Map(localGuests.map((seat) => [seat.id, seat]));
  const kept: Array<{ guest: GalaSourceSeat; seat: GalaSyncLocalSeat }> = [];
  const rest: GalaSourceSeat[] = [];
  for (const guest of sourceGuests) {
    const seat = unmatched.get(guest.id);
    const codeMatch = seat ? sameCode(seat, guest) : null;
    const isSame =
      seat !== undefined &&
      (samePhoto(seat, guest) ||
        (codeMatch !== false && sameName(seat.name, guest.name)) ||
        (codeMatch === true && sourceCodeCount.get(guest.actaCode) === 1));
    if (isSame) {
      kept.push({ guest, seat });
      unmatched.delete(seat.id);
    } else {
      rest.push(guest);
    }
  }

  // 2. Cùng người nhưng khác ghế. Ghép hết các cặp chắc chắn trước, để người
  // khác dùng chung mã ACTA không bị ghép nhầm.
  const pair = (
    guests: GalaSourceSeat[],
    isMatch: (seat: GalaSyncLocalSeat, guest: GalaSourceSeat) => boolean,
  ) => {
    const pairs = new Map<string, GalaSyncLocalSeat>();
    for (const guest of guests) {
      for (const seat of unmatched.values()) {
        if (!isMatch(seat, guest)) continue;
        pairs.set(guest.id, seat);
        unmatched.delete(seat.id);
        break;
      }
    }
    return pairs;
  };
  const certain = pair(
    rest,
    (seat, guest) =>
      samePhoto(seat, guest) ||
      (sameCode(seat, guest) === true && sameName(seat.name, guest.name)),
  );

  // 3. Phân loại khách chưa có ở đúng ghế.
  const reviews: GalaSyncReview[] = [];
  const toAdd: GalaSourceSeat[] = [];
  const contested = new Set<string>();
  for (const guest of rest) {
    const elsewhere = certain.get(guest.id);
    const occupant = localById.get(guest.id);
    if (elsewhere) {
      reviews.push({
        ...seatRef(guest),
        reason: 'ALREADY_SEATED',
        other: seatRef(elsewhere),
        accountName: null,
      });
    } else if (occupant?.registered) {
      contested.add(guest.id);
      reviews.push({
        ...seatRef(guest),
        reason: 'SEAT_TAKEN',
        other: seatRef(occupant),
        accountName: null,
      });
    } else {
      toAdd.push(guest);
    }
  }
  for (const seat of unmatched.values()) {
    if (!SOURCE_PHOTO_KEY.test(seat.photoKey) || contested.has(seat.id)) {
      continue;
    }
    reviews.push({
      ...seatRef(seat),
      reason: 'REMOVED_AT_SOURCE',
      other: null,
      accountName: null,
    });
  }

  // 4. Bổ sung từ tài khoản ACTA. Mỗi tài khoản chỉ được gắn với một ghế.
  const linkedUserIds = new Set(
    localGuests.flatMap((seat) => (seat.userId ? [seat.userId] : [])),
  );
  const seatsByCode = new Map<string, number>();
  for (const { actaCode } of [...localGuests, ...toAdd]) {
    const code = normalizeCode(actaCode);
    if (code) seatsByCode.set(code, (seatsByCode.get(code) ?? 0) + 1);
  }
  const fromAccount = (
    guest: Pick<
      GuestFields,
      'name' | 'actaCode' | 'phone' | 'email' | 'userId'
    >,
    ref: SeatRef,
  ): Pick<GalaSyncUpdateData, 'phone' | 'email' | 'userId'> => {
    const code = normalizeCode(guest.actaCode);
    const account = code ? accountByCode.get(code) : null;
    if (!account || (guest.userId && guest.userId !== account.id)) return {};
    if (!sameName(account.fullName, guest.name)) {
      // Đã liên kết thì tài khoản vốn đúng người, khách chỉ đổi tên.
      if (!guest.userId) {
        reviews.push({
          ...ref,
          reason: 'ACCOUNT_NAME_MISMATCH',
          other: null,
          accountName: account.fullName,
        });
      }
      return {};
    }

    const phone = (account.phoneNumber || '').slice(0, 30);
    const email = (account.email || '').slice(0, 160);
    const canLink =
      !guest.userId &&
      !linkedUserIds.has(account.id) &&
      (seatsByCode.get(code) ?? 0) <= 1;
    if (canLink) linkedUserIds.add(account.id);
    return {
      ...(!guest.phone && phone ? { phone } : {}),
      ...(!guest.email && email ? { email } : {}),
      ...(canLink ? { userId: account.id } : {}),
    };
  };

  const updates: GalaSyncUpdate[] = [];
  for (const { guest, seat } of kept) {
    // Khách tự đặt trên web mình đã có thông tin riêng, không động vào.
    if (!SOURCE_PHOTO_KEY.test(seat.photoKey)) continue;
    const data: GalaSyncUpdateData = {};
    for (const field of [
      'company',
      'jobTitle',
      'actaCode',
      'province',
    ] as const) {
      if (!seat[field] && guest[field]) data[field] = guest[field];
    }
    if (guest.photoKey && guest.photoKey !== seat.photoKey) {
      data.photoKey = guest.photoKey;
    }
    Object.assign(data, fromAccount({ ...seat, ...data }, seatRef(seat)));
    if (Object.keys(data).length > 0) {
      updates.push({
        ...seatRef(seat),
        guestKey: buildGalaGuestKey(seat),
        data,
      });
    }
  }

  // Cũng nghi trùng khi web Đại hội cho cùng một người giữ nhiều ghế.
  const known: Array<GalaSourceSeat | GalaSyncLocalSeat> = [...localGuests];
  const newGuests = toAdd.map((guest): GalaSyncNewGuest => {
    const base: GuestFields = {
      name: guest.name,
      company: guest.company,
      jobTitle: guest.jobTitle,
      actaCode: guest.actaCode,
      province: guest.province,
      photoKey: guest.photoKey,
      phone: '',
      email: '',
      userId: null,
    };
    const duplicate = known.find((seat) => isPossibleDuplicate(seat, guest));
    known.push(guest);
    return {
      ...seatRef(guest),
      // Chưa chắc là ai thì không gắn tài khoản.
      data: duplicate
        ? base
        : { ...base, ...fromAccount(base, seatRef(guest)) },
      possibleDuplicate: duplicate ? seatRef(duplicate) : null,
    };
  });

  const newSeats = source.filter((seat) => !localById.has(seat.id));
  const updateById = new Map(updates.map(({ seatId, data }) => [seatId, data]));
  return {
    previewKey: createHash('sha256')
      .update(
        JSON.stringify([
          newSeats.map((seat) => seat.id),
          newGuests.map((guest) => [
            guest.seatId,
            guest.data,
            guest.possibleDuplicate?.seatId ?? null,
          ]),
          updates.map(({ seatId, guestKey, data }) => [seatId, guestKey, data]),
        ]),
      )
      .digest('hex')
      .slice(0, 24),
    newSeats,
    newGuests,
    updates,
    reviews,
    unchanged: kept.length - updates.length,
    seatsAfter: [
      ...localGuests.map((seat) => ({ ...seat, ...updateById.get(seat.id) })),
      ...newGuests.map(({ seatId, data }) => ({ id: seatId, ...data })),
    ],
  };
}
