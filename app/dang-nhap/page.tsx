import { Suspense } from 'react';
import { GalaMemberLogin } from '@/components/khach/gala-member-login';
import { GalaLoadingScreen } from '@/components/khach/gala-ornaments';
import { GalaShell, galaMetadata } from '@/components/khach/gala-shell';

export const metadata = {
  ...galaMetadata,
  title: 'Đăng nhập hội viên · Đại hội ACTA 2026',
  robots: { index: false, follow: false },
};

export default function DangNhapPage() {
  return (
    <GalaShell>
      <Suspense fallback={<GalaLoadingScreen message='Đang mở…' />}>
        <GalaMemberLogin />
      </Suspense>
    </GalaShell>
  );
}
