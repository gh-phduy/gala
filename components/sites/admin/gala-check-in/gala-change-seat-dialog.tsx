'use client';

import { ArrowDown, ArrowUpDown } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useChangeGalaSeat } from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import type {
  GalaAdminGuest,
  GalaSeatTarget,
} from '@/types/admin/gala-check-in.type';
import { formatGalaSeat, GalaGuestPhoto } from './gala-guest-display';

interface GalaChangeSeatDialogProps {
  guest: GalaAdminGuest;
  target: GalaSeatTarget;
  onClose: () => void;
  onChanged: () => void;
}

/** Cho Super admin xem lại ai chuyển đi đâu trước khi đổi chỗ. */
export function GalaChangeSeatDialog({
  guest,
  target,
  onClose,
  onChanged,
}: GalaChangeSeatDialogProps) {
  const changeSeat = useChangeGalaSeat();
  const other = target.guest;

  const handleConfirm = async () => {
    try {
      await changeSeat.mutateAsync({
        seatId: guest.seatId,
        guestKey: guest.guestKey,
        toSeatId: target.seatId,
        toGuestKey: other?.guestKey,
      });
      toast.success(
        other
          ? `Đã hoán đổi chỗ của ${guest.fullName} và ${other.fullName}`
          : `Đã chuyển ${guest.fullName} sang ${formatGalaSeat(target)}`,
      );
      onChanged();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Chưa đổi được chỗ. Vui lòng thử lại.',
      );
      onClose();
    }
  };

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !changeSeat.isPending) onClose();
      }}
    >
      <AlertDialogContent className='max-h-[94dvh] overflow-y-auto rounded-lg sm:max-w-[460px]'>
        <AlertDialogHeader>
          <AlertDialogTitle className='text-xl'>
            {other ? 'Hoán đổi chỗ hai khách?' : 'Chuyển khách sang ghế mới?'}
          </AlertDialogTitle>
          <AlertDialogDescription className='text-base'>
            Thiệp khách đã lưu vẫn in chỗ cũ. Nhắc{' '}
            {other ? 'cả hai khách' : 'khách'} mở lại thiệp và tải bản mới.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className='grid justify-items-center gap-2'>
          <SeatMove guest={guest} from={guest} to={target} />
          {other && (
            <>
              <ArrowUpDown
                className='h-6 w-6 text-sky-700 dark:text-sky-300'
                aria-hidden='true'
              />
              <SeatMove guest={other} from={target} to={guest} />
            </>
          )}
        </div>

        <div className='grid gap-3'>
          <button
            type='button'
            onClick={() => void handleConfirm()}
            disabled={changeSeat.isPending}
            className='min-h-14 rounded-xl bg-sky-700 px-5 text-lg font-bold text-white transition hover:bg-sky-800 disabled:opacity-50'
          >
            {changeSeat.isPending
              ? 'Đang đổi chỗ…'
              : other
                ? 'Hoán đổi hai khách'
                : `Chuyển sang ${formatGalaSeat(target)}`}
          </button>
          <AlertDialogCancel
            disabled={changeSeat.isPending}
            className='mt-0 min-h-12 rounded-xl text-base font-semibold'
          >
            Chọn ghế khác
          </AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type SeatPosition = Pick<GalaAdminGuest, 'tableNo' | 'seatNo'>;

function SeatMove({
  guest,
  from,
  to,
}: {
  guest: GalaAdminGuest;
  from: SeatPosition;
  to: SeatPosition;
}) {
  return (
    <div className='flex w-full items-center gap-4 rounded-xl border border-border p-3'>
      <GalaGuestPhoto
        guest={guest}
        className='h-24 w-[72px] rounded-lg text-2xl'
      />
      <div className='min-w-0'>
        <p className='text-lg font-bold leading-snug'>{guest.fullName}</p>
        <p className='text-base text-muted-foreground'>
          {formatGalaSeat(from)}
        </p>
        <p className='flex items-center gap-1.5 text-base font-bold text-sky-800 dark:text-sky-200'>
          <ArrowDown className='h-4 w-4 shrink-0' aria-hidden='true' />
          <span className='sr-only'>chuyển sang</span>
          {formatGalaSeat(to)}
        </p>
      </div>
    </div>
  );
}
