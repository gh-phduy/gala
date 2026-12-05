'use client';

import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type {
  GalaAdminGuest,
  GalaPublicLayoutSeat,
  GalaPublicLayoutTable,
} from '@/types/admin/gala-check-in.type';
import { GalaGuestPhoto } from './gala-guest-display';

interface GalaTableSheetProps {
  table: GalaPublicLayoutTable;
  counts: { taken: number; present: number; free: number };
  movingGuest: GalaAdminGuest | null;
  /** Super admin: ghế trống chạm được để thêm thành viên. */
  canAssign?: boolean;
  /** Super admin: điền hoặc sửa đại diện bàn. */
  canEditRep?: boolean;
  onEditRep?: () => void;
  /** Super admin: xóa hết khách của bàn (có hỏi lại). */
  onClearTable?: () => void;
  loadingSeatId?: string;
  onPickSeat: (seat: GalaPublicLayoutSeat) => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onClose: () => void;
}

const ICON_BUTTON =
  'inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border hover:bg-muted disabled:opacity-30';

/** Danh sách 10 ghế của một bàn, trượt lên từ đáy màn hình điện thoại. */
export function GalaTableSheet({
  table,
  counts,
  movingGuest,
  canAssign = false,
  canEditRep = false,
  onEditRep,
  onClearTable,
  loadingSeatId,
  onPickSeat,
  onPrevious,
  onNext,
  onClose,
}: GalaTableSheetProps) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className='inset-x-0 bottom-0 top-auto mx-auto flex max-h-[88dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-b-none rounded-t-3xl border-x-0 border-b-0 p-0 sm:max-w-2xl sm:p-0'
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <header className='flex shrink-0 items-center gap-2 border-b border-border p-3'>
          <button
            type='button'
            onClick={onPrevious}
            disabled={!onPrevious}
            aria-label='Bàn trước'
            className={ICON_BUTTON}
          >
            <ChevronLeft className='h-6 w-6' aria-hidden='true' />
          </button>
          <div className='min-w-0 flex-1 text-center'>
            <DialogTitle className='text-2xl font-bold leading-tight'>
              Bàn {String(table.no).padStart(2, '0')}
            </DialogTitle>
            <DialogDescription className='text-sm'>
              {movingGuest
                ? 'Chọn ghế mới'
                : `${counts.present}/${counts.taken} đã đến, ${counts.free} ghế trống`}
            </DialogDescription>
          </div>
          <button
            type='button'
            onClick={onNext}
            disabled={!onNext}
            aria-label='Bàn sau'
            className={ICON_BUTTON}
          >
            <ChevronRight className='h-6 w-6' aria-hidden='true' />
          </button>
          <button
            type='button'
            onClick={onClose}
            aria-label='Đóng'
            className={`${ICON_BUTTON} border-transparent`}
          >
            <X className='h-6 w-6' aria-hidden='true' />
          </button>
        </header>

        {(table.rep || canEditRep) && (
          <div className='shrink-0 border-b border-border px-4 py-3'>
            <button
              type='button'
              disabled={!canEditRep}
              onClick={onEditRep}
              className={`flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition ${
                table.rep
                  ? 'bg-violet-50 text-violet-950 enabled:active:bg-violet-100 dark:bg-violet-950 dark:text-violet-50'
                  : 'border border-dashed border-muted-foreground/50 text-muted-foreground enabled:active:bg-muted'
              }`}
            >
              <span className='inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-700 text-white'>
                {table.rep ? (
                  <Crown className='h-5 w-5' aria-hidden='true' />
                ) : (
                  <Plus className='h-5 w-5' aria-hidden='true' />
                )}
              </span>
              <span className='min-w-0 flex-1'>
                <span className='block text-xs font-semibold uppercase tracking-wide opacity-70'>
                  Đại diện bàn
                </span>
                <span className='block truncate text-base font-bold'>
                  {table.rep ? table.rep.name : 'Chưa có, chạm để điền'}
                </span>
                {table.rep && (table.rep.jobTitle || table.rep.company) && (
                  <span className='block truncate text-sm opacity-80'>
                    {[table.rep.jobTitle, table.rep.company]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
              </span>
              {canEditRep && table.rep && (
                <Pencil
                  className='h-4 w-4 shrink-0 opacity-60'
                  aria-hidden='true'
                />
              )}
            </button>
          </div>
        )}

        <ul className='min-h-0 flex-1 divide-y divide-border overflow-y-auto overscroll-contain'>
          {table.seats.map((seat) => (
            <li key={seat.id}>
              <SeatRow
                seat={seat}
                isRep={seat.id === table.rep?.seatId}
                movingGuest={movingGuest}
                canAssign={canAssign}
                isLoading={seat.id === loadingSeatId}
                onPick={() => onPickSeat(seat)}
              />
            </li>
          ))}
        </ul>
        {onClearTable && counts.taken > 0 && (
          <div className='shrink-0 border-t border-border px-4 py-3'>
            <button
              type='button'
              onClick={onClearTable}
              className='inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-700 px-4 text-base font-semibold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950'
            >
              <Trash2 className='h-5 w-5' aria-hidden='true' />
              Xóa hết khách của bàn
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SeatRow({
  seat,
  isRep,
  movingGuest,
  canAssign,
  isLoading,
  onPick,
}: {
  seat: GalaPublicLayoutSeat;
  isRep: boolean;
  movingGuest: GalaAdminGuest | null;
  canAssign: boolean;
  isLoading: boolean;
  onPick: () => void;
}) {
  const isCurrent = seat.id === movingGuest?.seatId;
  const canPick = movingGuest ? !isCurrent : seat.registered || canAssign;
  const isAssign = !movingGuest && !seat.registered && canAssign;
  const status = !seat.registered
    ? null
    : seat.checkedIn
      ? { label: 'Đã có mặt', tone: 'text-emerald-700 dark:text-emerald-300' }
      : { label: 'Chưa đến', tone: 'text-amber-700 dark:text-amber-300' };
  const action = isCurrent
    ? 'Chỗ hiện tại'
    : movingGuest
      ? seat.registered
        ? 'Hoán đổi'
        : 'Chuyển vào'
      : isAssign
        ? 'Thêm người'
        : '';

  return (
    <button
      type='button'
      data-seat={seat.id}
      disabled={!canPick || isLoading}
      onClick={onPick}
      className={`flex min-h-[72px] w-full items-center gap-3 px-4 py-2.5 text-left transition enabled:active:bg-muted ${
        isCurrent ? 'bg-sky-50 dark:bg-sky-950' : ''
      }`}
    >
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-bold tabular-nums ${
          !seat.registered
            ? 'border-2 border-dashed border-border text-muted-foreground'
            : seat.checkedIn
              ? 'bg-emerald-600 text-white'
              : 'bg-amber-300 text-amber-950'
        }`}
      >
        <span className='sr-only'>Ghế </span>
        {seat.no}
      </span>

      {seat.registered && (
        <GalaGuestPhoto
          guest={{ fullName: seat.name, photoUrl: seat.photoUrl }}
          className='h-[52px] w-10 rounded-lg text-sm'
        />
      )}

      <span className='min-w-0 flex-1'>
        <span
          className={`block text-base leading-snug ${
            seat.registered ? 'font-bold' : 'text-muted-foreground'
          }`}
        >
          {seat.registered
            ? seat.name
            : seat.heldFor
              ? `Giữ cho ${seat.heldFor}`
              : 'Ghế trống'}
        </span>
        {isRep && (
          <span className='mt-0.5 inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-800 dark:bg-violet-950 dark:text-violet-200'>
            <Crown className='h-3 w-3' aria-hidden='true' />
            Đại diện bàn
          </span>
        )}
        {status && (
          <span className={`block text-sm font-semibold ${status.tone}`}>
            {status.label}
          </span>
        )}
      </span>

      {isLoading ? (
        <Loader2
          className='h-5 w-5 shrink-0 animate-spin'
          aria-label='Đang mở'
        />
      ) : action ? (
        <span
          className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-bold ${
            isCurrent
              ? 'text-sky-800 dark:text-sky-200'
              : isAssign
                ? 'border border-emerald-700 text-emerald-800 dark:text-emerald-300'
                : seat.registered
                  ? 'border border-sky-700 text-sky-800 dark:text-sky-200'
                  : 'bg-sky-700 text-white'
          }`}
        >
          {action}
        </span>
      ) : (
        canPick && (
          <ChevronRight
            className='h-5 w-5 shrink-0 text-muted-foreground'
            aria-hidden='true'
          />
        )
      )}
    </button>
  );
}
