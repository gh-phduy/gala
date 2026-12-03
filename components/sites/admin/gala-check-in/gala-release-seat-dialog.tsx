'use client';

import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useReleaseGalaSeat } from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import type { GalaAdminGuest } from '@/types/admin/gala-check-in.type';
import { formatGalaSeat, GalaGuestPhoto } from './gala-guest-display';

interface GalaReleaseSeatDialogProps {
  guest: GalaAdminGuest;
  onClose: () => void;
  onReleased: () => void;
}

/** Hỏi lại trước khi xóa chỗ, vì không khôi phục được. */
export function GalaReleaseSeatDialog({
  guest,
  onClose,
  onReleased,
}: GalaReleaseSeatDialogProps) {
  const releaseSeat = useReleaseGalaSeat();

  const handleRelease = async () => {
    try {
      await releaseSeat.mutateAsync({
        seatId: guest.seatId,
        guestKey: guest.guestKey,
      });
      toast.success(
        `Đã xóa chỗ của ${guest.fullName}. ${formatGalaSeat(guest)} đang trống.`,
      );
      onReleased();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Chưa xóa được chỗ. Vui lòng thử lại.',
      );
      onClose();
    }
  };

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !releaseSeat.isPending) onClose();
      }}
    >
      <AlertDialogContent className='max-h-[94dvh] overflow-y-auto rounded-lg sm:max-w-[460px]'>
        <AlertDialogHeader>
          <AlertDialogTitle className='text-xl'>
            Xóa chỗ của khách này?
          </AlertDialogTitle>
          <AlertDialogDescription className='text-base'>
            Thiệp sẽ hết hiệu lực và người khác có thể đặt ghế này ngay. Thao
            tác này không khôi phục được. Nếu vẫn muốn tham dự, khách phải đặt
            chỗ lại.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className='flex items-center gap-4 rounded-xl border border-border p-3'>
          <GalaGuestPhoto
            guest={guest}
            className='h-24 w-[72px] rounded-lg text-2xl'
          />
          <div className='min-w-0'>
            <p className='text-lg font-bold leading-snug'>{guest.fullName}</p>
            <p className='text-base text-muted-foreground'>
              {formatGalaSeat(guest)}
            </p>
          </div>
        </div>

        <div className='grid gap-3'>
          <button
            type='button'
            onClick={() => void handleRelease()}
            disabled={releaseSeat.isPending}
            className='min-h-14 rounded-xl bg-red-700 px-5 text-lg font-bold text-white transition hover:bg-red-800 disabled:opacity-50'
          >
            {releaseSeat.isPending ? 'Đang xóa…' : 'Xóa chỗ'}
          </button>
          <AlertDialogCancel
            disabled={releaseSeat.isPending}
            className='mt-0 min-h-12 rounded-xl text-base font-semibold'
          >
            Giữ lại
          </AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
