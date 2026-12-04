import axios, { type AxiosResponse } from 'axios';
import { getGalaCredentials, notifyUnauthorized } from '@/lib/session';

/** Cùng hình dạng lỗi với acta-admin để các thông báo lỗi giữ nguyên. */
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

export interface ApiRequestOptions {
  data?: unknown;
  params?: Record<string, unknown>;
  timeout?: number;
  /** Các khóa dưới đây do mã chép từ admin truyền vào; token thật lấy từ phiên. */
  accessToken?: string;
  refreshToken?: string;
  user?: unknown;
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

function serverMessage(data: unknown): string | undefined {
  const message = (data as { message?: unknown } | undefined)?.message;
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' ? message : undefined;
}

async function makeRequest<TData>(
  method: HttpMethod,
  url: string,
  options?: ApiRequestOptions,
): Promise<AxiosResponse<TData>> {
  const credentials = getGalaCredentials();
  if (!credentials) {
    throw new APIError('Chưa có token. Vui lòng dán token admin.', 401);
  }
  try {
    return await axios.request<TData>({
      method,
      url,
      baseURL: credentials.apiUrl,
      timeout: options?.timeout ?? 15_000,
      params: options?.params,
      headers: {
        // FormData (ảnh thư mời, ảnh chân dung): để trình duyệt tự đặt boundary.
        ...(options?.data instanceof FormData
          ? {}
          : { 'Content-Type': 'application/json' }),
        Authorization: `Bearer ${credentials.accessToken}`,
      },
      ...(method !== 'GET' && { data: options?.data ?? {} }),
    });
  } catch (error) {
    if (!axios.isAxiosError(error)) {
      throw new APIError(
        error instanceof Error ? error.message : 'Lỗi không xác định.',
      );
    }
    const status = error.response?.status;
    // 401: token hết hạn hoặc tài khoản bị khóa. 403 là thiếu quyền cho một
    // thao tác (ví dụ đổi chỗ khi không phải Super admin) nên không đăng xuất.
    if (status === 401) notifyUnauthorized();
    throw new APIError(
      serverMessage(error.response?.data) ??
        (status
          ? `Máy chủ trả lỗi ${status}.`
          : 'Không kết nối được máy chủ. Kiểm tra mạng hoặc địa chỉ API.'),
      status,
      error.response?.data,
    );
  }
}

export const api = {
  get: <TData = unknown>(url: string, options?: ApiRequestOptions) =>
    makeRequest<TData>('GET', url, options),
  post: <TData = unknown>(url: string, options?: ApiRequestOptions) =>
    makeRequest<TData>('POST', url, options),
  put: <TData = unknown>(url: string, options?: ApiRequestOptions) =>
    makeRequest<TData>('PUT', url, options),
  patch: <TData = unknown>(url: string, options?: ApiRequestOptions) =>
    makeRequest<TData>('PATCH', url, options),
  delete: <TData = unknown>(url: string, options?: ApiRequestOptions) =>
    makeRequest<TData>('DELETE', url, options),
};

export default api;
