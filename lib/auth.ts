/** Phần thông tin tài khoản app cần, lấy từ `GET /auth/current-user`. */
export interface AuthUser {
  id: string;
  referenceId: string;
  fullName: string;
  role: string;
}

/** `Role.admin` của server: Super admin, được đổi chỗ, đổi gian, đồng bộ. */
export const SUPER_ADMIN_ROLE = 'admin';
