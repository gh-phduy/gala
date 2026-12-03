import { GalaShell, galaMetadata } from '@/components/khach/gala-shell';
import { GalaPersonalInvitation } from '@/components/khach/gala-personal-invitation';

export const metadata = {
  ...galaMetadata,
  title: 'Thiệp mời Đại hội ACTA 2026',
  robots: { index: false, follow: false },
};

/** `/thiep/<slug>`: Worker trả trang này cho mọi đường dẫn dưới /thiep. */
export default function ThiepPage() {
  return (
    <GalaShell>
      <GalaPersonalInvitation />
    </GalaShell>
  );
}
