import { Prisma } from '../generated/prisma/client';
import { normalizeVietnamesePhone } from '../common/utils/vietnamese-phone.util';
import { stripVietnameseDiacritics } from './constants/gala-event.constants';

/**
 * Luật nhận diện một người trên sơ đồ Gala, dùng chung cho tự đặt chỗ, Super
 * admin gán chỗ, đồng bộ từ web Đại hội và soát vé, để các luồng không lệch nhau.
 */

/** So tên không phân biệt hoa thường, dấu và ký tự phân cách. */
export function normalizeGalaName(name: string): string {
  return stripVietnameseDiacritics(name)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function isSameGalaName(a: string, b: string): boolean {
  const name = normalizeGalaName(a);
  return name !== '' && name === normalizeGalaName(b);
}

/**
 * Hai SĐT là một khi cùng số Việt Nam sau chuẩn hóa. Số không đọc được theo
 * dạng Việt Nam (số nước ngoài, số 11 chữ số cũ) thì so phần chữ số.
 */
export function isSameGalaPhone(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const normalizedA = normalizeVietnamesePhone(a);
  const normalizedB = normalizeVietnamesePhone(b);
  if (normalizedA && normalizedB) return normalizedA === normalizedB;
  const digitsA = String(a ?? '').replace(/\D/g, '');
  return digitsA.length >= 8 && digitsA === String(b ?? '').replace(/\D/g, '');
}

export interface GalaMemberIdentity {
  id: string;
  referenceId: string;
  fullName: string;
}

type SeatIdentity = {
  id: string;
  userId: string | null;
  actaCode: string;
  name: string;
};

/**
 * Ghế của một thành viên trong các ghế đã có khách. Ghế đã gắn tài khoản thì
 * chắc chắn. Ghế lấy từ web Đại hội chỉ có mã VN, mà một mã có thể giữ chỗ cho
 * cả người đi cùng: ưu tiên ghế cùng tên; mã chỉ có đúng một ghế thì vẫn tính
 * là của người đó (tên trên vé hay viết khác tên tài khoản), còn nhiều ghế mà
 * không ghế nào cùng tên là ghế của người đi cùng.
 */
export function pickMemberSeat<T extends SeatIdentity>(
  seats: T[],
  member: GalaMemberIdentity,
): T | null {
  const sorted = [...seats].sort((a, b) => a.id.localeCompare(b.id));
  const linked = sorted.find((seat) => seat.userId === member.id);
  if (linked) return linked;

  const code = member.referenceId.trim().toUpperCase();
  if (!code) return null;
  const byCode = sorted.filter(
    (seat) => !seat.userId && seat.actaCode.trim().toUpperCase() === code,
  );
  return (
    byCode.find((seat) => isSameGalaName(seat.name, member.fullName)) ??
    (byCode.length === 1 ? byCode[0] : null)
  );
}

/** Đúng những gì thành viên tự đặt chỗ sẽ điền vào ghế, thêm tên doanh nghiệp. */
export const MEMBER_SELECT = {
  id: true,
  fullName: true,
  referenceId: true,
  phoneNumber: true,
  avatarUrl: true,
  province: true,
  // Doanh nghiệp duy nhất của thành viên (api.acta.vn chỉ trả doanh nghiệp mới nhất).
  company: true,
} satisfies Prisma.ActaUserSelect;

export type GalaMemberRow = Prisma.ActaUserGetPayload<{
  select: typeof MEMBER_SELECT;
}>;

export function memberSeatFields(user: GalaMemberRow) {
  return {
    name: (user.fullName || 'Khách mời ACTA').trim().slice(0, 120),
    actaCode: (user.referenceId || '').trim().toUpperCase().slice(0, 30),
    company: (user.company || '').trim().slice(0, 160),
    province: (user.province || '').trim().slice(0, 80),
    photoKey: (user.avatarUrl || '').trim().slice(0, 500),
  };
}

/**
 * Mã thật có dạng `vn-12345`, nhưng người gõ hay viết `VN12345`, `vn 12345`
 * hoặc chỉ phần số. Có chữ cái khác thì coi là tên. `exactCode` là mã đầy đủ
 * để tìm khớp tuyệt đối trước, vì tìm "chứa" có thể ra hàng trăm mã dài hơn.
 */
export function parseMemberQuery(raw: string): {
  codeTerm: string | null;
  exactCode: string | null;
  nameTerm: string | null;
} {
  const query = raw.trim().replace(/\s+/g, ' ');
  const code = query.match(/^([a-z]{2})?\s*-?\s*(\d+)$/i);
  if (code) {
    const prefix = (code[1] ?? 'vn').toLowerCase();
    return {
      codeTerm: code[1] ? `${prefix}-${code[2]}` : code[2],
      exactCode: `${prefix}-${code[2]}`,
      nameTerm: null,
    };
  }
  return {
    codeTerm: null,
    exactCode: null,
    nameTerm: query.length >= 2 ? query : null,
  };
}
