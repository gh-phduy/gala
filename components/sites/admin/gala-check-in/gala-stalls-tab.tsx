'use client';

import { useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { useAdminGalaStalls } from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import type { GalaAdminStall } from '@/types/admin/gala-check-in.type';
import { GalaFilterButtons } from './gala-filter-buttons';
import { GalaStallDetailDialog } from './gala-stall-detail-dialog';
import { GalaStallRegisterDialog } from './gala-stall-register-dialog';
import { galaStallName } from './gala-stall-side';
import { galaStallSideLabel } from './gala-stall-side';

type StallFilter = 'all' | 'registered' | 'free';

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

/** Gian hàng doanh nghiệp: Ban tổ chức xem liên hệ; Super admin đổi gian, xóa đăng ký. */
export function GalaStallsTab({ canManage }: { canManage: boolean }) {
  const { data, isLoading, isError, isFetching, refetch } =
    useAdminGalaStalls();
  const [filter, setFilter] = useState<StallFilter>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  // Gian đang sửa thông tin (mở từ chi tiết gian).
  const [editId, setEditId] = useState<string | null>(null);

  const stalls = useMemo(() => data?.stalls ?? [], [data]);
  const editing = stalls.find((stall) => stall.stallId === editId) ?? null;
  const registered = stalls.filter((stall) => stall.registered).length;
  const visible = useMemo(() => {
    const q = normalize(query.trim());
    return stalls.filter(
      (stall) =>
        (filter === 'all' || (filter === 'registered') === stall.registered) &&
        (!q ||
          normalize(
            `${stall.code} ${stall.company} ${stall.contactName} ${stall.phone}`,
          ).includes(q)),
    );
  }, [stalls, filter, query]);
  const open = stalls.find((stall) => stall.stallId === openId) ?? null;

  if (stalls.length === 0) {
    return (
      <div className='rounded-2xl border border-border bg-card p-8 text-center text-base text-muted-foreground'>
        {isLoading ? (
          'Đang tải gian hàng…'
        ) : (
          <>
            <p>
              {isError
                ? 'Chưa tải được danh sách gian hàng.'
                : 'Chưa có gian hàng nào. Super admin bấm "Lấy chỗ ngồi từ web Đại hội" ở tab Sơ đồ bàn để lấy gian hàng.'}
            </p>
            <button
              type='button'
              onClick={() => void refetch()}
              className='mt-4 min-h-12 rounded-xl border border-border px-6 font-semibold text-foreground hover:bg-muted'
            >
              Tải lại
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className='space-y-3 sm:space-y-4 md:rounded-2xl md:border md:border-border md:bg-card md:p-6'>
      <div className='flex items-center justify-between gap-3'>
        <p className='text-base'>
          <strong className='text-2xl tabular-nums'>{registered}</strong>
          <span className='tabular-nums'>/{stalls.length}</span> gian có doanh
          nghiệp
        </p>
        <button
          type='button'
          onClick={() => void refetch()}
          aria-label='Làm mới danh sách gian hàng'
          title='Làm mới danh sách gian hàng'
          className='inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border hover:bg-muted'
        >
          <RefreshCw
            className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`}
            aria-hidden='true'
          />
        </button>
      </div>

      <GalaFilterButtons<StallFilter>
        label='Lọc gian hàng'
        value={filter}
        onChange={setFilter}
        options={[
          { key: 'all', label: 'Tất cả', count: stalls.length },
          { key: 'registered', label: 'Đã đăng ký', count: registered },
          {
            key: 'free',
            label: 'Còn trống',
            count: stalls.length - registered,
          },
        ]}
      />

      <label className='relative block'>
        <span className='sr-only'>Tìm gian hàng</span>
        <Search
          className='pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground'
          aria-hidden='true'
        />
        <input
          type='search'
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='Mã gian, doanh nghiệp, người đại diện, SĐT'
          className='h-12 w-full rounded-xl border border-input bg-background pl-11 pr-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring'
        />
      </label>

      {visible.length === 0 ? (
        <p className='py-6 text-center text-base text-muted-foreground'>
          Không có gian nào phù hợp.
        </p>
      ) : (
        (['left', 'right'] as const).map((side) => {
          const items = visible.filter((stall) =>
            side === 'left' ? stall.side === 'left' : stall.side !== 'left',
          );
          if (items.length === 0) return null;
          return (
            <section key={side} className='space-y-2'>
              <h3 className='text-sm font-bold uppercase tracking-wide text-muted-foreground'>
                {galaStallSideLabel(side)}
              </h3>
              <ul className='grid gap-2 sm:grid-cols-2 xl:grid-cols-3'>
                {items.map((stall) => (
                  <li key={stall.stallId}>
                    <StallRow
                      stall={stall}
                      canAdd={canManage}
                      onOpen={() => setOpenId(stall.stallId)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}

      {open && !open.registered && canManage && (
        <GalaStallRegisterDialog
          key={open.stallId}
          stall={open}
          onClose={() => setOpenId(null)}
        />
      )}

      {open?.registered && (
        <GalaStallDetailDialog
          key={open.stallId}
          stall={open}
          stalls={stalls}
          canManage={canManage}
          onClose={() => setOpenId(null)}
          onEdit={
            canManage
              ? () => {
                  setOpenId(null);
                  setEditId(open.stallId);
                }
              : undefined
          }
        />
      )}

      {editing?.registered && canManage && (
        <GalaStallRegisterDialog
          key={`edit-${editing.stallId}`}
          stall={editing}
          onClose={() => setEditId(null)}
        />
      )}
    </div>
  );
}

function StallRow({
  stall,
  canAdd,
  onOpen,
}: {
  stall: GalaAdminStall;
  /** Super admin: gian trống bấm được để thêm doanh nghiệp. */
  canAdd: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type='button'
      onClick={onOpen}
      disabled={!stall.registered && !canAdd}
      className={`group flex min-h-[72px] w-full items-center gap-3 rounded-xl border bg-background px-3 py-2.5 text-left transition enabled:hover:bg-muted ${
        !stall.registered && canAdd
          ? 'border-dashed border-border enabled:hover:border-amber-400'
          : 'border-border'
      }`}
    >
      <span
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-base font-bold tabular-nums ${
          stall.registered
            ? 'bg-amber-300 text-amber-950'
            : 'border-2 border-dashed border-border text-muted-foreground'
        }`}
      >
        {stall.code}
      </span>
      {stall.registered && stall.images[0] && (
        <img
          src={stall.images[0].url}
          alt=''
          loading='lazy'
          className='h-12 w-12 shrink-0 rounded-lg object-cover'
        />
      )}
      <span className='min-w-0 flex-1'>
        <span
          className={`block truncate text-base leading-snug ${
            stall.registered ? 'font-bold' : 'text-muted-foreground'
          }`}
        >
          {stall.registered ? galaStallName(stall) : 'Còn trống'}
        </span>
        {!stall.registered && canAdd && (
          <span className='block text-sm font-semibold text-amber-700 group-hover:text-amber-600 dark:text-amber-300'>
            + Thêm doanh nghiệp
          </span>
        )}
        {stall.registered && (
          <span className='block truncate text-sm text-muted-foreground'>
            {[stall.contactName, stall.phone].filter(Boolean).join(' · ') ||
              'Chưa có liên hệ'}
          </span>
        )}
      </span>
    </button>
  );
}
