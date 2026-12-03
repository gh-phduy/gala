import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Quản lý Đại hội ACTA',
  description: 'Soát vé, sơ đồ bàn và gian hàng Đại hội ACTA dành cho Super admin.',
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
