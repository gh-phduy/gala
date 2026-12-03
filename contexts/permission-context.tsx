'use client';

import { SUPER_ADMIN_ROLE } from '@/lib/auth';
import { useGalaSession } from '@/lib/session';

/**
 * Thay cho permission-context của admin. Chỉ để ẩn hoặc hiện nút; server
 * vẫn kiểm lại quyền ở mỗi lần gọi.
 */
export function usePermissionContext() {
  const { user } = useGalaSession();
  return { isSuperAdmin: user?.role === SUPER_ADMIN_ROLE };
}
