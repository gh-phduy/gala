'use client';

import { useState } from 'react';
import { galaStallName } from './gala-stall-side';
import type { GalaAdminStall } from '@/types/admin/gala-check-in.type';
import { GalaFilterButtons } from './gala-filter-buttons';
import { galaStallSideLabel } from './gala-stall-side';

/** Chọn gian đích theo hai cánh; gian đã có doanh nghiệp thì sẽ hoán đổi. */
export function GalaStallPicker({
  current,
  stalls,
  onPick,
}: {
  current: GalaAdminStall;
  stalls: GalaAdminStall[];
  onPick: (target: GalaAdminStall) => void;
}) {
  const [onlyFree, setOnlyFree] = useState(false);
  const others = stalls.filter(
    (stall) =>
      stall.stallId !== current.stallId && (!onlyFree || !stall.registered),
  );
  const freeCount = stalls.filter((stall) => !stall.registered).length;

  return (
    <div className='min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6'>
      <p className='text-base text-muted-foreground'>
        Chọn gian mới. Chọn gian đã có doanh nghiệp thì hai bên hoán đổi.
      </p>
      <GalaFilterButtons<'all' | 'free'>
        label='Lọc gian đích'
        value={onlyFree ? 'free' : 'all'}
        onChange={(key) => setOnlyFree(key === 'free')}
        options={[
          { key: 'all', label: 'Tất cả', count: stalls.length - 1 },
          { key: 'free', label: 'Còn trống', count: freeCount },
        ]}
      />
      {others.length === 0 ? (
        <p className='py-6 text-center text-base text-muted-foreground'>
          Không còn gian trống. Chọn "Tất cả" để hoán đổi với doanh nghiệp khác.
        </p>
      ) : (
        (['left', 'right'] as const).map((side) => {
          const items = others.filter((stall) =>
            side === 'left' ? stall.side === 'left' : stall.side !== 'left',
          );
          if (items.length === 0) return null;
          return (
            <section key={side} className='space-y-2'>
              <h3 className='text-sm font-bold uppercase tracking-wide text-muted-foreground'>
                {galaStallSideLabel(side)}
              </h3>
              <ul className='grid grid-cols-2 gap-2 sm:grid-cols-3'>
                {items.map((stall) => (
                  <li key={stall.stallId}>
                    <button
                      type='button'
                      onClick={() => onPick(stall)}
                      aria-label={
                        stall.registered
                          ? `Hoán đổi với gian ${stall.code}, ${galaStallName(stall)}`
                          : `Chuyển sang gian ${stall.code}, còn trống`
                      }
                      className={`flex min-h-16 w-full flex-col items-start justify-center rounded-xl px-3 py-2 text-left transition ${
                        stall.registered
                          ? 'border border-amber-300 bg-amber-50 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:hover:bg-amber-950'
                          : 'border-2 border-dashed border-emerald-600/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                      }`}
                    >
                      <span className='text-base font-bold tabular-nums'>
                        {stall.code}
                      </span>
                      <span
                        className={`block w-full truncate text-sm ${
                          stall.registered
                            ? 'text-foreground'
                            : 'font-semibold text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {stall.registered ? galaStallName(stall) : 'Còn trống'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
