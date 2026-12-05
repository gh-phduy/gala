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
import { useClearGalaTable } from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import type { GalaPublicLayoutTable } from '@/types/admin/gala-check-in.type';

/** Hỏi lại trước khi xóa hết khách của bàn, vì không khôi phục được. */
export function GalaClearTableDialog({
  table,
  onClose,
}: {
  table: GalaPublicLayoutTable;
  onClose: () => void;
}) {
  const clear = useClearGalaTable();
  const label = `Bàn ${String(table.no).padStart(2, '0')}`;
  const taken = table.seats.filter((seat) => seat.registered);
  const present = taken.filter((seat) => seat.checkedIn);
  const toClear = taken.filter((seat) => !seat.checkedIn);

  const handleClear = async () => {
    try {
      const res = await clear.mutateAsync(table.no);
      toast.success(
        `Đã xóa ${res.cleared} khách khỏi ${label}.${
          res.keptCheckedIn
            ? ` Giữ lại ${res.keptCheckedIn} khách đã có mặt.`
            : ''
        }`,
      );
      onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Chưa xóa được. Vui lòng thử lại.',
      );
    }
  };

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !clear.isPending) onClose();
      }}
    >
      <AlertDialogContent className='max-h-[94dvh] overflow-y-auto rounded-lg sm:max-w-[480px]'>
        <AlertDialogHeader>
          <AlertDialogTitle className='text-xl'>
            Xóa hết khách của {label}?
          </AlertDialogTitle>
          <AlertDialogDescription className='text-base'>
            {toClear.length} khách sẽ mất chỗ, thiệp của họ hết hiệu lực và ghế
            trống lại. Thao tác này không khôi phục được. Đại diện bàn và ghế
            đang giữ không đổi.
            {present.length > 0 &&
              ` ${present.length} khách đã có mặt được giữ lại.`}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {toClear.length > 0 && (
          <ul className='max-h-48 divide-y divide-border overflow-y-auto rounded-xl border border-border text-sm'>
            {toClear.map((seat) => (
              <li key={seat.id} className='flex gap-2 px-3 py-2'>
                <span className='w-14 shrink-0 font-semibold tabular-nums'>
                  Ghế {seat.no}
                </span>
                <span className='min-w-0 truncate'>{seat.name}</span>
              </li>
            ))}
          </ul>
        )}

        <div className='grid gap-3'>
          <button
            type='button'
            onClick={() => void handleClear()}
            disabled={clear.isPending || toClear.length === 0}
            className='min-h-14 rounded-xl bg-red-700 px-5 text-lg font-bold text-white transition hover:bg-red-800 disabled:opacity-50'
          >
            {clear.isPending
              ? 'Đang xóa…'
              : toClear.length === 0
                ? 'Bàn không còn khách để xóa'
                : `Xóa ${toClear.length} khách`}
          </button>
          <AlertDialogCancel
            disabled={clear.isPending}
            className='mt-0 min-h-12 rounded-xl text-base font-semibold'
          >
            Giữ lại
          </AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
