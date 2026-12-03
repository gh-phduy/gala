import { Suspense } from 'react';
import { GalaLetterExperience } from '@/components/khach/gala-letter-experience';
import { GalaLoadingScreen } from '@/components/khach/gala-ornaments';
import { GalaShell, galaMetadata } from '@/components/khach/gala-shell';

export const metadata = galaMetadata;

export default function DaiHoiPage() {
  return (
    <GalaShell>
      <Suspense fallback={<GalaLoadingScreen message='Đang mở thư mời…' />}>
        <GalaLetterExperience />
      </Suspense>
    </GalaShell>
  );
}
