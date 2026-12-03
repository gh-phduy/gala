import { GalaEventStall } from '../generated/prisma/client';
import { createHash } from 'crypto';
import { isSameGalaName } from './gala-member.util';

/** Khóa ảnh do web Đại hội cấp, cùng dạng với ảnh chân dung của ghế. */
const SOURCE_IMAGE_KEY = /^photos\/[\w.-]+$/;
const STALL_CODE = /^[AB]\d{2}$/;
const MAX_STALL_IMAGES = 8;

export interface GalaSourceStall {
  id: string;
  code: string;
  side: 'left' | 'right';
  position: number;
  registered: boolean;
  company: string;
  contactName: string;
  website: string;
  description: string;
  imageKeys: string[];
}

export type GalaSyncLocalStall = GalaEventStall & {
  images: Array<{ key: string }>;
};

/** Thông tin doanh nghiệp của một gian, không gồm vị trí. */
type StallFields = Pick<
  GalaSourceStall,
  'company' | 'contactName' | 'website' | 'description'
>;

interface StallRef {
  stallId: string;
  code: string;
  company: string;
}

/** Gian đang trống bên mình nhận doanh nghiệp từ web Đại hội. */
export interface GalaStallClaim extends StallRef {
  data: StallFields;
  imageKeys: string[];
}

/** Cùng doanh nghiệp: chỉ điền ô còn trống, ảnh chỉ khi bên mình chưa có. */
export interface GalaStallUpdate extends StallRef {
  data: Partial<Omit<StallFields, 'company'>>;
  imageKeys: string[];
}

/**
 * Chỉ báo, không tự sửa:
 * - STALL_TAKEN: gian này bên mình là doanh nghiệp khác (`sourceCompany` là bên kia).
 * - STALL_REMOVED_AT_SOURCE: bên mình có doanh nghiệp, web Đại hội đã trống.
 */
export interface GalaStallReview extends StallRef {
  reason: 'STALL_TAKEN' | 'STALL_REMOVED_AT_SOURCE';
  sourceCompany: string | null;
}

export interface GalaStallSyncPlan {
  /** Đổi khi bất kỳ thứ gì sẽ được ghi thay đổi. */
  previewKey: string;
  newStalls: GalaSourceStall[];
  claims: GalaStallClaim[];
  updates: GalaStallUpdate[];
  reviews: GalaStallReview[];
  unchanged: number;
}

function readText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Website hiện thành link công khai: chỉ nhận http(s). */
function readWebsite(value: unknown): string {
  const url = readText(value, 200);
  return /^https?:\/\/\S+$/i.test(url) ? url : '';
}

/**
 * Gian hàng trong dữ liệu web Đại hội. Không có danh sách gian thì coi như không
 * có gian nào để đồng bộ, không làm hỏng phần ghế.
 */
export function parseGalaSourceStalls(payload: unknown): GalaSourceStall[] {
  const stalls = isRecord(payload) ? payload.stalls : null;
  if (!Array.isArray(stalls)) return [];

  const result = new Map<string, GalaSourceStall>();
  for (const stall of stalls as unknown[]) {
    if (!isRecord(stall)) throw new Error('gian hàng không hợp lệ');
    const code = readText(stall.code, 20).toUpperCase();
    const position = stall.position;
    if (
      !STALL_CODE.test(code) ||
      stall.id !== code ||
      result.has(code) ||
      (stall.side !== 'left' && stall.side !== 'right') ||
      typeof position !== 'number' ||
      !Number.isInteger(position) ||
      position < 1 ||
      typeof stall.registered !== 'boolean'
    ) {
      throw new Error(`gian hàng không hợp lệ: ${code || '?'}`);
    }
    const company = readText(stall.company, 160);
    if (stall.registered && !company) {
      throw new Error(`gian ${code} thiếu tên doanh nghiệp`);
    }
    const images = Array.isArray(stall.images) ? stall.images : [];
    result.set(code, {
      id: code,
      code,
      side: stall.side,
      position,
      registered: stall.registered,
      company,
      contactName: readText(stall.contactName, 120),
      website: readWebsite(stall.website),
      description: readText(stall.description, 500),
      // Không nhận URL lạ: khóa này sẽ thành địa chỉ ảnh trên web công khai.
      imageKeys: images
        .map((image) => (isRecord(image) ? readText(image.key, 500) : ''))
        .filter((key) => SOURCE_IMAGE_KEY.test(key))
        .slice(0, MAX_STALL_IMAGES),
    });
  }
  return [...result.values()];
}

function fieldsOf(stall: GalaSourceStall): StallFields {
  return {
    company: stall.company,
    contactName: stall.contactName,
    website: stall.website,
    description: stall.description,
  };
}

/**
 * Đối chiếu gian hàng giống ghế: gian chưa có thì thêm, gian trống nhận doanh
 * nghiệp từ web Đại hội, cùng doanh nghiệp thì chỉ điền ô trống, khác doanh
 * nghiệp hay web kia đã trống thì chỉ báo để Super admin xem.
 */
export function planGalaStallSync(
  source: GalaSourceStall[],
  local: GalaSyncLocalStall[],
): GalaStallSyncPlan {
  const localById = new Map(local.map((stall) => [stall.id, stall]));
  const newStalls: GalaSourceStall[] = [];
  const claims: GalaStallClaim[] = [];
  const updates: GalaStallUpdate[] = [];
  const reviews: GalaStallReview[] = [];
  let unchanged = 0;

  for (const stall of source) {
    const mine = localById.get(stall.id);
    if (!mine) {
      newStalls.push(stall);
      continue;
    }
    const ref = { stallId: mine.id, code: mine.code, company: mine.company };
    if (!mine.registered) {
      if (stall.registered) {
        claims.push({
          ...ref,
          company: stall.company,
          data: fieldsOf(stall),
          imageKeys: stall.imageKeys,
        });
      } else {
        unchanged += 1;
      }
      continue;
    }
    if (!stall.registered) {
      reviews.push({
        ...ref,
        reason: 'STALL_REMOVED_AT_SOURCE',
        sourceCompany: null,
      });
      continue;
    }
    if (!isSameGalaName(mine.company, stall.company)) {
      reviews.push({
        ...ref,
        reason: 'STALL_TAKEN',
        sourceCompany: stall.company,
      });
      continue;
    }

    const data: GalaStallUpdate['data'] = {};
    for (const field of ['contactName', 'website', 'description'] as const) {
      if (!mine[field] && stall[field]) data[field] = stall[field];
    }
    const imageKeys = mine.images.length === 0 ? stall.imageKeys : [];
    if (Object.keys(data).length > 0 || imageKeys.length > 0) {
      updates.push({ ...ref, data, imageKeys });
    } else {
      unchanged += 1;
    }
  }

  return {
    previewKey: createHash('sha256')
      .update(
        JSON.stringify([
          newStalls,
          claims.map(({ stallId, data, imageKeys }) => [
            stallId,
            data,
            imageKeys,
          ]),
          updates.map(({ stallId, data, imageKeys }) => [
            stallId,
            data,
            imageKeys,
          ]),
        ]),
      )
      .digest('hex')
      .slice(0, 24),
    newStalls,
    claims,
    updates,
    reviews,
    unchanged,
  };
}
