import axios, { type AxiosRequestConfig } from 'axios';
import type {
  BookGalaGuestSeatPayload,
  ConfirmGalaSeatPayload,
  GalaInvitationView,
  GalaLayoutResponse,
  RegisterGalaStallPayload,
} from '@/types/gala-event.type';
import { clearMemberToken, readMemberToken } from './member-session';

export const GALA_DEFAULT_SLUG = 'dai-hoi-5-12';

/** Máy chủ đăng nhập ACTA; dữ liệu Đại hội thì gọi `/api` của chính web này. */
export const ACTA_API_URL = 'https://api.acta.vn';

const DEFAULT_TIMEOUT_MS = 15_000;
const GUEST_BOOKING_TIMEOUT_MS = 45_000;
/** Tối đa 8 ảnh sản phẩm phải lưu xong trước khi trả lời. */
const STALL_REGISTRATION_TIMEOUT_MS = 90_000;

/** Cùng hình dạng lỗi với acta-social để các biểu mẫu rẽ nhánh như cũ. */
export class APIError<TError = unknown> extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public response?: TError,
  ) {
    super(message);
    this.name = 'APIError';
  }
}

function serverMessage(data: unknown): string | undefined {
  const message = (data as { message?: unknown } | undefined)?.message;
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' && message ? message : undefined;
}

interface GalaRequest {
  method: 'GET' | 'POST';
  path: string;
  data?: unknown;
  /** Gắn token hội viên nếu có. */
  withMember?: boolean;
  timeout?: number;
}

async function request<T>({
  method,
  path,
  data,
  withMember = true,
  timeout = DEFAULT_TIMEOUT_MS,
}: GalaRequest): Promise<T> {
  const token = withMember ? readMemberToken() : null;
  const config: AxiosRequestConfig = {
    method,
    url: `/api${path}`,
    timeout,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    ...(method !== 'GET' && { data: data ?? {} }),
  };
  try {
    const res = await axios.request<T>(config);
    return res.data;
  } catch (error) {
    if (!axios.isAxiosError(error)) {
      throw new APIError(
        error instanceof Error ? error.message : 'Lỗi không xác định.',
      );
    }
    const status = error.response?.status;
    // Token hội viên hết hạn: đăng xuất để trang tải lại như khách.
    if (status === 401 && token) clearMemberToken();
    throw new APIError(
      serverMessage(error.response?.data) ??
        (status
          ? 'Có lỗi xảy ra. Vui lòng thử lại.'
          : 'Không kết nối được. Vui lòng kiểm tra mạng và thử lại.'),
      status,
      error.response?.data,
    );
  }
}

const eventPath = (slug: string) =>
  `/gala-events/${encodeURIComponent(slug)}`;

export const galaEventApi = {
  /** Ai cũng xem được; đăng nhập thì kèm ghế và thiệp của người đó. */
  getLayout(slug: string = GALA_DEFAULT_SLUG): Promise<GalaLayoutResponse> {
    return request({ method: 'GET', path: `${eventPath(slug)}/layout` });
  },

  getMyInvitation(
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<GalaInvitationView | null> {
    return request({ method: 'GET', path: `${eventPath(slug)}/my-invitation` });
  },

  confirmSeat(
    payload: ConfirmGalaSeatPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<GalaInvitationView> {
    return request({
      method: 'POST',
      path: `${eventPath(slug)}/confirm-seat`,
      data: payload,
    });
  },

  bookGuestSeat(
    { photo, ...fields }: BookGalaGuestSeatPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<GalaInvitationView> {
    const form = new FormData();
    form.append('seatId', fields.seatId);
    form.append('fullName', fields.fullName);
    form.append('phoneNumber', fields.phoneNumber);
    form.append('photo', photo);
    return request({
      method: 'POST',
      path: `${eventPath(slug)}/guest-bookings`,
      data: form,
      // Khách ngoài ACTA không có tài khoản: không gửi token.
      withMember: false,
      // Máy chủ còn phải lưu ảnh; mạng điện thoại yếu dễ quá 15 giây.
      timeout: GUEST_BOOKING_TIMEOUT_MS,
    });
  },

  getPublicInvitation(
    invitationSlug: string,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<GalaInvitationView> {
    return request({
      method: 'GET',
      path: `${eventPath(slug)}/invitations/${encodeURIComponent(invitationSlug)}`,
      withMember: false,
    });
  },

  recordInvitationOpen(
    invitationSlug: string,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ ok: boolean; openedAt: string; openCount: number }> {
    return request({
      method: 'POST',
      path: `${eventPath(slug)}/invitations/${encodeURIComponent(invitationSlug)}/open`,
      withMember: false,
    });
  },

  /** Không cần đăng nhập; có đăng nhập thì gian gắn với tài khoản. */
  registerStall(
    { images, ...fields }: RegisterGalaStallPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ stallId: string; code: string }> {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      if (typeof value === 'string') form.append(key, value);
    }
    for (const image of images) form.append('images', image);
    return request({
      method: 'POST',
      path: `${eventPath(slug)}/stalls/register`,
      data: form,
      timeout: STALL_REGISTRATION_TIMEOUT_MS,
    });
  },
};

export interface ActaLoginResult {
  ok: boolean;
  accessToken?: string;
  message?: string;
}

/**
 * Đăng nhập tài khoản ACTA. Máy chủ trả 200 kèm `success: false` khi sai mật
 * khẩu, nên phải đọc `success` chứ không dựa vào mã HTTP.
 */
export async function loginActaMember(
  username: string,
  password: string,
): Promise<ActaLoginResult> {
  try {
    const res = await axios.post<{
      success?: boolean;
      message?: string;
      accessToken?: string;
    }>(
      `${ACTA_API_URL}/auth/login`,
      { username, password },
      { timeout: DEFAULT_TIMEOUT_MS },
    );
    const body = res.data;
    if (body?.success && body.accessToken) {
      return { ok: true, accessToken: body.accessToken };
    }
    return {
      ok: false,
      message: body?.message || 'Sai tài khoản hoặc mật khẩu.',
    };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      if (status === 429) {
        return {
          ok: false,
          message: 'Bạn thử đăng nhập quá nhiều lần. Vui lòng đợi một phút.',
        };
      }
      const message = serverMessage(error.response?.data);
      if (message) return { ok: false, message };
      if (!status) {
        return {
          ok: false,
          message: 'Không kết nối được máy chủ ACTA. Vui lòng kiểm tra mạng.',
        };
      }
    }
    return { ok: false, message: 'Chưa đăng nhập được. Vui lòng thử lại.' };
  }
}
