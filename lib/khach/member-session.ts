'use client';

import { useSyncExternalStore } from 'react';

/**
 * Phiên hội viên ACTA trên web Đại hội: chỉ là accessToken lấy từ
 * `POST https://api.acta.vn/auth/login`, lưu trên máy này. Tên, ảnh, mã VN của
 * hội viên do API trả trong `currentGuest` của sơ đồ.
 */
export const MEMBER_TOKEN_KEY = 'gala.memberToken';
const CHANGE_EVENT = 'gala-member-token-change';

export function readMemberToken(): string | null {
  try {
    return localStorage.getItem(MEMBER_TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

function notify() {
  try {
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Không có window (lúc build): bỏ qua.
  }
}

export function saveMemberToken(token: string) {
  try {
    localStorage.setItem(MEMBER_TOKEN_KEY, token);
  } catch {
    // Bộ nhớ bị chặn: phiên chỉ sống tới khi tải lại trang.
  }
  notify();
}

export function clearMemberToken() {
  try {
    localStorage.removeItem(MEMBER_TOKEN_KEY);
  } catch {
    // Bỏ qua.
  }
  notify();
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Lúc dựng trang tĩnh chưa biết đã đăng nhập hay chưa: `ready` = false. */
const SERVER_SNAPSHOT = '__server__';

export function useMemberSession(): {
  token: string | null;
  ready: boolean;
  isLoggedIn: boolean;
} {
  const value = useSyncExternalStore(
    subscribe,
    () => readMemberToken() ?? '',
    () => SERVER_SNAPSHOT,
  );
  const ready = value !== SERVER_SNAPSHOT;
  const token = ready && value ? value : null;
  return { token, ready, isLoggedIn: Boolean(token) };
}

/** Đường dẫn đăng nhập rồi quay về `callbackUrl` (chỉ đường dẫn trong web này). */
export function loginHref(callbackUrl: string): string {
  return `/dang-nhap?callbackUrl=${encodeURIComponent(callbackUrl)}`;
}

export function safeCallbackUrl(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/';
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return '/';
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return '/';
  }
}
