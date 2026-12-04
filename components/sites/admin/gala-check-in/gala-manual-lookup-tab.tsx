'use client';

import { useState } from 'react';
import { ChevronRight, Search, X } from 'lucide-react';
import { useAdminGalaGuests } from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import type {
  AdminGalaGuestsQuery,
  GalaAdminGuest,
} from '@/types/admin/gala-check-in.type';
import { GalaFilterButtons } from './gala-filter-buttons';
import { formatGalaSeat, GalaGuestPhoto } from './gala-guest-display';

export type GalaGuestStatus = NonNullable<AdminGalaGuestsQuery['status']>;

interface GalaManualLookupTabProps {
  status: GalaGuestStatus;
  onStatusChange: (status: GalaGuestStatus) => void;
  onSelectGuest: (guest: GalaAdminGuest) => void;
}

export function GalaManualLookupTab({
  status,
  onStatusChange,
  onSelectGuest,
}: GalaManualLookupTabProps) {
  const [search, setSearch] = useState('');
  const { data, isLoading, isError, refetch } = useAdminGalaGuests({
    q: search.trim() || undefined,
    status,
  });

  const guests = data?.guests ?? [];
  const stats = data?.stats;

  return (
    <div className='space-y-3'>
      <div className='relative'>
        <Search
          className='pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground'
          aria-hidden='true'
        />
        <input
          type='text'
          inputMode='search'
          enterKeyHint='search'
          autoComplete='off'
          aria-label='Tìm khách theo họ tên, mã ACTA, số điện thoại hoặc số bàn'
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder='Họ tên, mã ACTA, số bàn…'
          className='h-14 w-full rounded-xl border-2 border-input bg-background pl-12 pr-14 text-lg outline-none focus:border-emerald-600'
        />
        {search && (
          <button
            type='button'
            onClick={() => setSearch('')}
            aria-label='Xóa nội dung tìm'
            className='absolute right-1.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted'
          >
            <X className='h-5 w-5' aria-hidden='true' />
          </button>
        )}
      </div>

      <GalaFilterButtons
        label='Lọc khách'
        value={status}
        onChange={onStatusChange}
        options={[
          { key: 'all', label: 'Tất cả', count: stats?.registered },
          { key: 'pending', label: 'Chưa đến', count: stats?.pendingCheckIn },
          { key: 'checked_in', label: 'Đã có mặt', count: stats?.checkedIn },
        ]}
      />

      {guests.length === 0 ? (
        <div className='rounded-2xl border border-border bg-card p-8 text-center text-base text-muted-foreground'>
          {isLoading ? (
            'Đang tải danh sách khách…'
          ) : isError ? (
            <>
              <p>Chưa tải được danh sách khách.</p>
              <button
                type='button'
                onClick={() => void refetch()}
                className='mt-4 min-h-12 rounded-xl border border-border px-6 font-semibold text-foreground hover:bg-muted'
              >
                Tải lại
              </button>
            </>
          ) : (
            'Không có khách nào phù hợp. Thử gõ ngắn hơn hoặc đổi bộ lọc.'
          )}
        </div>
      ) : (
        <>
          {search.trim() && (
            <p className='px-1 text-base text-muted-foreground' role='status'>
              Tìm thấy {guests.length} khách
            </p>
          )}
          <div className='grid gap-2.5 md:grid-cols-2'>
            {guests.map((guest) => (
              <button
                key={guest.seatId}
                type='button'
                onClick={() => onSelectGuest(guest)}
                className={`flex items-center gap-3.5 rounded-2xl border p-3 text-left transition active:scale-[0.99] ${
                  guest.checkedIn
                    ? 'border-emerald-500/50 bg-emerald-50 dark:bg-emerald-950'
                    : 'border-border bg-card hover:bg-muted/50'
                }`}
              >
                <GalaGuestPhoto
                  guest={guest}
                  className='h-[84px] w-16 rounded-xl text-lg'
                />
                <span className='min-w-0 flex-1'>
                  <span className='block text-lg font-bold leading-snug text-foreground'>
                    {guest.fullName}
                  </span>
                  <span className='block text-base font-semibold text-foreground'>
                    {formatGalaSeat(guest)}
                  </span>
                  <span className='block text-sm text-muted-foreground'>
                    {guest.isExternalGuest
                      ? 'Khách ngoài ACTA'
                      : guest.actaCode || 'Chưa có mã ACTA'}
                    {', '}
                    {guest.phoneNumber
                      ? `số đuôi ${guest.phoneNumber.slice(-3)}`
                      : 'chưa có số'}
                  </span>
                  {guest.invitedBy && (
                    <span className='block truncate text-sm text-amber-800 dark:text-amber-300'>
                      Khách mời của {guest.invitedBy}
                    </span>
                  )}
                  <span
                    className={`block text-sm font-bold ${
                      guest.checkedIn
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {guest.checkedIn ? 'Đã có mặt' : 'Chưa đến'}
                  </span>
                </span>
                <ChevronRight
                  className='h-5 w-5 shrink-0 text-muted-foreground'
                  aria-hidden='true'
                />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
