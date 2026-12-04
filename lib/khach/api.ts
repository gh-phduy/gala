import axios, { type AxiosRequestConfig } from 'axios';
import type {
  GalaInvitationView,
  GalaLayoutResponse,
  RegisterGalaStallPayload,
} from '@/types/gala-event.type';

export const GALA_DEFAULT_SLUG = 'dai-hoi-5-12';

const DEFAULT_TIMEOUT_MS = 15_000;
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
  timeout?: number;
}

async function request<T>({
  method,
  path,
  data,
  timeout = DEFAULT_TIMEOUT_MS,
}: GalaRequest): Promise<T> {
  const config: AxiosRequestConfig = {
    method,
    url: `/api${path}`,
    timeout,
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

const eventPath = (slug: string) => `/gala-events/${encodeURIComponent(slug)}`;

export const galaEventApi = {
  /** Ai cũng xem được. Chỗ ngồi do Ban tổ chức xếp ở /admin. */
  getLayout(slug: string = GALA_DEFAULT_SLUG): Promise<GalaLayoutResponse> {
    return request({ method: 'GET', path: `${eventPath(slug)}/layout` });
  },

  getPublicInvitation(
    invitationSlug: string,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<GalaInvitationView> {
    return request({
      method: 'GET',
      path: `${eventPath(slug)}/invitations/${encodeURIComponent(invitationSlug)}`,
    });
  },

  recordInvitationOpen(
    invitationSlug: string,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ ok: boolean; openedAt: string; openCount: number }> {
    return request({
      method: 'POST',
      path: `${eventPath(slug)}/invitations/${encodeURIComponent(invitationSlug)}/open`,
    });
  },

  /** Doanh nghiệp tự đăng ký gian trống, không cần tài khoản. */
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
