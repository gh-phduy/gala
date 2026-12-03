'use client';

import GalaCheckInPage from '@/components/gala/gala-check-in-page';
import { GalaTokenGate } from '@/components/gala/gala-token-gate';

export default function HomePage() {
  return (
    <GalaTokenGate>
      <div className='px-3 pt-3 sm:px-0 sm:pt-0'>
        <GalaCheckInPage />
      </div>
    </GalaTokenGate>
  );
}
