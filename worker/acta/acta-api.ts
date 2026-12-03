import type { PrismaClient } from '../generated/prisma/client';
import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '../shims/nest-common';

/**
 * Web này không có tài khoản riêng: hội viên và Super admin dùng token ACTA
 * (đăng nhập trên web, hoặc dán từ admin.acta.vn). Mỗi token được hỏi lại
 * api.acta.vn; hồ sơ trả về được chép vào `gala_acta_users` để các service
 * gala (chép từ acta-main-server) đọc như bảng `users` cũ.
 */
export const ACTA_SUPER_ADMIN_ROLE = 'admin';
const CACHE_MS = 60_000;

export interface ActaProfile {
  id: string;
  referenceId: string;
  fullName: string;
  role: string;
  avatarUrl: string | null;
  phoneNumber: string | null;
  email: string | null;
}

interface CurrentUserResponse {
  id: string;
  referenceId: string;
  fullName: string;
  avatarUrl?: string | null;
  role?: string;
  status?: string;
  isActive?: boolean;
}

/** Token đã được api.acta.vn chấp nhận thì phần payload đáng tin: lấy SĐT, email. */
function decodePayload(token: string): { phoneNumber?: string; email?: string } {
  try {
    const part = token.split('.')[1] ?? '';
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(json, (c) => c.charCodeAt(0))));
  } catch {
    return {};
  }
}

// Mỗi isolate giữ kết quả 1 phút để trang sơ đồ (tải lại mỗi 15 giây) không hỏi ACTA liên tục.
const cache = new Map<string, { profile: ActaProfile; at: number }>();

export function readBearer(request: Request): string | null {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

export class ActaApi {
  constructor(
    private readonly baseUrl: string,
    private readonly prisma: PrismaClient,
  ) {}

  private async call<T>(path: string, token: string): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Chưa kết nối được hệ thống ACTA để kiểm tra đăng nhập. Vui lòng thử lại.',
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new UnauthorizedException(
        'Phiên đăng nhập ACTA đã hết hạn. Vui lòng đăng nhập lại.',
      );
    }
    if (!response.ok) {
      throw new ServiceUnavailableException(
        `Hệ thống ACTA đang trả lỗi ${response.status}. Vui lòng thử lại sau.`,
      );
    }
    return (await response.json()) as T;
  }

  /** Hồ sơ của token, đồng thời cập nhật bản sao trong `gala_acta_users`. */
  async verify(token: string): Promise<ActaProfile> {
    const hit = cache.get(token);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.profile;

    const me = await this.call<CurrentUserResponse>('/auth/current-user', token);
    if (!me?.id || me.isActive === false || me.status === 'inactive') {
      throw new UnauthorizedException('Tài khoản ACTA này không còn hoạt động.');
    }
    const payload = decodePayload(token);
    const profile: ActaProfile = {
      id: me.id,
      referenceId: me.referenceId ?? '',
      fullName: me.fullName ?? '',
      role: me.role ?? '',
      avatarUrl: me.avatarUrl ?? null,
      phoneNumber: payload.phoneNumber ?? null,
      email: payload.email ?? null,
    };
    await this.prisma.actaUser.upsert({
      where: { id: profile.id },
      create: {
        id: profile.id,
        referenceId: profile.referenceId,
        fullName: profile.fullName,
        role: profile.role,
        avatarUrl: profile.avatarUrl,
        phoneNumber: profile.phoneNumber,
        email: profile.email,
      },
      update: {
        referenceId: profile.referenceId,
        fullName: profile.fullName,
        role: profile.role,
        avatarUrl: profile.avatarUrl,
        phoneNumber: profile.phoneNumber,
        email: profile.email,
      },
    });
    cache.set(token, { profile, at: Date.now() });
    if (cache.size > 500) cache.delete(cache.keys().next().value as string);
    return profile;
  }

  /** Chỉ Super admin (role `admin` trên ACTA) được vào /admin. */
  async verifySuperAdmin(token: string): Promise<ActaProfile> {
    const profile = await this.verify(token);
    if (profile.role !== ACTA_SUPER_ADMIN_ROLE) {
      throw new ForbiddenException(
        'Chỉ Super admin ACTA được dùng trang quản lý Đại hội.',
      );
    }
    return profile;
  }

  /**
   * Tìm thành viên ACTA bằng quyền của Super admin (GET /users?searchTerm=) và
   * chép vào `gala_acta_users` để tìm kiếm, gán chỗ chạy như trên server cũ.
   */
  async syncMembers(adminToken: string, query: string): Promise<void> {
    const term = query.trim();
    if (!term) return;
    const params = new URLSearchParams({ searchTerm: term, limit: '30', page: '1' });
    const result = await this.call<{ data?: ActaMemberRow[] } | ActaMemberRow[]>(
      `/users?${params.toString()}`,
      adminToken,
    );
    const rows = Array.isArray(result) ? result : (result.data ?? []);
    for (const row of rows) {
      if (!row?.id) continue;
      const data = {
        referenceId: row.referenceId ?? '',
        fullName: row.fullName ?? '',
        gender: row.gender ?? null,
        phoneNumber: row.phoneNumber ?? null,
        email: row.email ?? null,
        avatarUrl: row.avatar?.fileUrl ?? null,
        company: row.businesses?.[0]?.name ?? null,
        role: row.role ?? null,
      };
      await this.prisma.actaUser.upsert({
        where: { id: row.id },
        create: { id: row.id, ...data },
        update: data,
      });
    }
  }
}

interface ActaMemberRow {
  id: string;
  referenceId?: string;
  fullName?: string;
  gender?: string | null;
  phoneNumber?: string | null;
  email?: string | null;
  role?: string | null;
  avatar?: { fileUrl?: string | null } | null;
  businesses?: Array<{ name?: string | null }>;
}
