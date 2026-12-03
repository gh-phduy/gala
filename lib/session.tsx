'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { AuthUser } from '@/lib/auth';

/**
 * Thay cho NextAuth của acta-admin: Ban tổ chức dán JWT lấy từ trang admin
 * (`/api/auth/session` → `accessToken`). Token chỉ nằm trong trình duyệt của
 * máy đang dùng, không có trong mã nguồn hay lúc build.
 */
const API_URL_KEY = 'gala.apiUrl';
const TOKEN_KEY = 'gala.accessToken';

export interface GalaCredentials {
  apiUrl: string;
  accessToken: string;
}

interface GalaSessionValue {
  /** `undefined` khi chưa đọc xong bộ nhớ trình duyệt. */
  credentials: GalaCredentials | null | undefined;
  user: AuthUser | null;
  setSession: (credentials: GalaCredentials, user: AuthUser) => void;
  clearSession: (reason?: string) => void;
  /** Lý do lần gần nhất phải đăng nhập lại (token hết hạn, bị xóa…). */
  signOutReason: string | null;
}

const GalaSessionContext = createContext<GalaSessionValue | null>(null);

// Lớp gọi API đọc token ở đây thay vì nhận qua props, để giữ nguyên mã
// `gala-event-api.ts` chép từ admin.
let current: GalaCredentials | null = null;
let onUnauthorized: (() => void) | null = null;

export function getGalaCredentials(): GalaCredentials | null {
  return current;
}

export function notifyUnauthorized() {
  onUnauthorized?.();
}

/**
 * API nằm cùng tên miền (Worker phục vụ cả trang lẫn /api). Chạy `next dev`
 * riêng thì đặt NEXT_PUBLIC_API_URL trỏ tới `wrangler dev`.
 */
export function galaApiUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '');
  return configured || `${window.location.origin}/api`;
}

function readStorage(): GalaCredentials | null {
  try {
    // Bản đầu lưu địa chỉ API do người dùng nhập; giờ API luôn cùng tên miền.
    localStorage.removeItem(API_URL_KEY);
    const accessToken = localStorage.getItem(TOKEN_KEY);
    return accessToken ? { apiUrl: galaApiUrl(), accessToken } : null;
  } catch {
    return null;
  }
}

export function GalaSessionProvider({ children }: { children: ReactNode }) {
  const [credentials, setCredentials] = useState<
    GalaCredentials | null | undefined
  >(undefined);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [signOutReason, setSignOutReason] = useState<string | null>(null);

  const clearSession = useCallback((reason?: string) => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      // Bộ nhớ bị chặn: vẫn xóa token khỏi bộ nhớ trang.
    }
    current = null;
    setCredentials(null);
    setUser(null);
    setSignOutReason(reason ?? null);
  }, []);

  const setSession = useCallback(
    (next: GalaCredentials, nextUser: AuthUser) => {
      try {
        localStorage.setItem(TOKEN_KEY, next.accessToken);
      } catch {
        // Không lưu được thì token chỉ sống tới khi đóng tab.
      }
      current = next;
      setCredentials(next);
      setUser(nextUser);
      setSignOutReason(null);
    },
    [],
  );

  useEffect(() => {
    onUnauthorized = () =>
      clearSession('Token đã hết hạn hoặc không còn quyền. Vui lòng dán token mới.');
    return () => {
      onUnauthorized = null;
    };
  }, [clearSession]);

  useEffect(() => {
    const saved = readStorage();
    current = saved;
    setCredentials(saved);
  }, []);

  return (
    <GalaSessionContext.Provider
      value={{ credentials, user, setSession, clearSession, signOutReason }}
    >
      {children}
    </GalaSessionContext.Provider>
  );
}

export function useGalaSession(): GalaSessionValue {
  const value = useContext(GalaSessionContext);
  if (!value) throw new Error('useGalaSession cần GalaSessionProvider');
  return value;
}

/** Cùng hình dạng với `useSession` của next-auth mà các hook gala đang dùng. */
export function useSession() {
  const { credentials, user } = useGalaSession();
  return {
    data: credentials
      ? {
          accessToken: credentials.accessToken,
          refreshToken: undefined as string | undefined,
          user: user ?? undefined,
        }
      : null,
  };
}
