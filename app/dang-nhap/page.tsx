'use client';

import { useEffect } from 'react';
import { GalaLoadingScreen } from '@/components/khach/gala-ornaments';
import { GalaShell } from '@/components/khach/gala-shell';

/**
 * Web Đại hội không còn đăng nhập hội viên: chỗ ngồi do Ban tổ chức xếp ở
 * /admin. Link cũ tới trang này chuyển về trang chủ (giữ ?seat=… nếu có).
 */
export default function DangNhapPage() {
  useEffect(() => {
    const seat = new URLSearchParams(window.location.search)
      .get('callbackUrl')
      ?.match(/seat=([A-Z0-9-]+)/i)?.[1];
    window.location.replace(seat ? `/?seat=${seat}#seating-section` : '/');
  }, []);
  return (
    <GalaShell>
      <GalaLoadingScreen message='Đang mở…' />
    </GalaShell>
  );
}
