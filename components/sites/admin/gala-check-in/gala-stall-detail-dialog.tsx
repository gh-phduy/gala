'use client';

import { useState } from 'react';
import { galaStallName } from './gala-stall-side';
import {
  ArrowLeft,
  ArrowLeftRight,
  Copy,
  ExternalLink,
  Mail,
  Pencil,
  Phone,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  useChangeGalaStall,
  useReleaseGalaStall,
} from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import type { GalaAdminStall } from '@/types/admin/gala-check-in.type';
import { GalaStallPicker } from './gala-stall-picker';
import { galaStallPlaceLabel } from '@/lib/gala-venue';

type StallConfirm =
  { kind: 'release' } | { kind: 'change'; target: GalaAdminStall };

/** Chi tiết gian cho Ban tổ chức; Super admin đổi gian hoặc xóa đăng ký. */
export function GalaStallDetailDialog({
  stall,
  stalls,
  canManage,
  onClose,
  onEdit,
}: {
  stall: GalaAdminStall;
  stalls: GalaAdminStall[];
  canManage: boolean;
  onClose: () => void;
  /** Super admin: mở hộp sửa thông tin gian. */
  onEdit?: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const [confirm, setConfirm] = useState<StallConfirm | null>(null);
  const release = useReleaseGalaStall();
  const change = useChangeGalaStall();
  const pending = release.isPending || change.isPending;

  const copyPhone = async () => {
    try {
      await navigator.clipboard.writeText(stall.phone);
      toast.success('Đã chép số điện thoại.');
    } catch {
      toast.error('Chưa chép được. Vui lòng chọn số và chép tay.');
    }
  };

  const handleRelease = async () => {
    try {
      await release.mutateAsync({
        stallId: stall.stallId,
        company: stall.company,
      });
      toast.success(`Đã xóa đăng ký. Gian ${stall.code} đang trống.`);
      onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Chưa xóa được. Vui lòng thử lại.',
      );
      setConfirm(null);
    }
  };

  const handleChange = async (target: GalaAdminStall) => {
    try {
      const res = await change.mutateAsync({
        stallId: stall.stallId,
        company: stall.company,
        toStallId: target.stallId,
        ...(target.registered ? { toCompany: target.company } : {}),
      });
      toast.success(
        res.swapped
          ? `Đã hoán đổi: ${galaStallName(stall)} sang gian ${target.code}, ${galaStallName(target)} sang gian ${stall.code}.`
          : `Đã chuyển ${galaStallName(stall)} sang gian ${target.code}.`,
      );
      onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Chưa đổi được. Vui lòng thử lại.',
      );
      setConfirm(null);
    }
  };

  const rows: Array<[string, string]> = [
    ['Người đại diện', stall.contactName],
    ['Website', stall.website],
    [
      'Đăng ký lúc',
      stall.registeredAt
        ? new Date(stall.registeredAt).toLocaleString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
          })
        : '',
    ],
  ];

  const target = confirm?.kind === 'change' ? confirm.target : null;

  return (
    <>
      <Dialog
        open={!confirm}
        onOpenChange={(next) => {
          if (!next && !pending) onClose();
        }}
      >
        <DialogContent className='flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl sm:p-0'>
          <DialogHeader className='shrink-0 flex-row items-center gap-3 border-b border-border py-2 pl-2 pr-2 sm:pl-4'>
            {picking ? (
              <button
                type='button'
                onClick={() => setPicking(false)}
                aria-label='Quay lại thông tin gian'
                className='inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full hover:bg-muted'
              >
                <ArrowLeft className='h-6 w-6' aria-hidden='true' />
              </button>
            ) : (
              <Store
                className='ml-2 h-6 w-6 shrink-0 text-amber-700'
                aria-hidden='true'
              />
            )}
            <div className='min-w-0 flex-1 text-left'>
              <DialogTitle className='truncate text-xl leading-snug'>
                {picking ? `Đổi gian ${stall.code}` : galaStallName(stall)}
              </DialogTitle>
              <DialogDescription className='truncate text-base'>
                {picking
                  ? galaStallName(stall)
                  : `Gian ${stall.code} · ${galaStallPlaceLabel(stall)}`}
              </DialogDescription>
            </div>
            <button
              type='button'
              onClick={onClose}
              aria-label='Đóng'
              className='inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full hover:bg-muted'
            >
              <X className='h-6 w-6' aria-hidden='true' />
            </button>
          </DialogHeader>

          {picking ? (
            <GalaStallPicker
              current={stall}
              stalls={stalls}
              onPick={(next) => setConfirm({ kind: 'change', target: next })}
            />
          ) : (
            <div className='min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6'>
              {stall.phone ? (
                <div className='flex flex-wrap items-center gap-2'>
                  <a
                    href={`tel:${stall.phone}`}
                    className='inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-base font-bold text-white hover:bg-emerald-800'
                  >
                    <Phone className='h-5 w-5' aria-hidden='true' />
                    <span className='tabular-nums'>{stall.phone}</span>
                  </a>
                  <button
                    type='button'
                    onClick={() => void copyPhone()}
                    className='inline-flex min-h-12 items-center gap-2 rounded-xl border border-border px-4 text-base font-semibold hover:bg-muted'
                  >
                    <Copy className='h-5 w-5' aria-hidden='true' />
                    Chép số
                  </button>
                </div>
              ) : (
                <p className='rounded-xl bg-muted p-3 text-base text-muted-foreground'>
                  Gian này chưa có số điện thoại (lấy từ web Đại hội cũ).
                </p>
              )}
              {stall.email && (
                <a
                  href={`mailto:${stall.email}`}
                  className='inline-flex items-center gap-2 text-base font-semibold underline underline-offset-4'
                >
                  <Mail className='h-5 w-5' aria-hidden='true' />
                  {stall.email}
                </a>
              )}

              <dl className='divide-y divide-border rounded-xl border border-border text-base'>
                {rows
                  .filter(([, value]) => value)
                  .map(([label, value]) => (
                    <div key={label} className='flex gap-3 px-3 py-2.5'>
                      <dt className='w-32 shrink-0 text-muted-foreground'>
                        {label}
                      </dt>
                      <dd className='min-w-0 flex-1 break-words font-medium'>
                        {label === 'Website' ? (
                          <a
                            href={value}
                            target='_blank'
                            rel='noopener noreferrer'
                            className='inline-flex items-center gap-1 underline underline-offset-4'
                          >
                            {value.replace(/^https?:\/\//i, '')}
                            <ExternalLink
                              className='h-4 w-4'
                              aria-hidden='true'
                            />
                          </a>
                        ) : (
                          value
                        )}
                      </dd>
                    </div>
                  ))}
              </dl>

              {stall.description && (
                <p className='whitespace-pre-line text-base leading-relaxed'>
                  {stall.description}
                </p>
              )}

              {stall.images.length > 0 && (
                <div className='grid grid-cols-3 gap-2 sm:grid-cols-4'>
                  {stall.images.map((image, idx) => (
                    <a
                      key={image.id}
                      href={image.url}
                      target='_blank'
                      rel='noopener noreferrer'
                      aria-label={`Mở ảnh ${idx + 1} của ${galaStallName(stall)}`}
                    >
                      <img
                        src={image.url}
                        alt=''
                        loading='lazy'
                        className='aspect-square w-full rounded-lg object-cover'
                      />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {canManage && !picking && (
            <footer className='grid shrink-0 grid-cols-2 gap-2 border-t border-border px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 sm:px-6'>
              {onEdit && (
                <button
                  type='button'
                  onClick={onEdit}
                  className='col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-base font-bold text-amber-950 hover:bg-amber-400'
                >
                  <Pencil className='h-5 w-5' aria-hidden='true' />
                  Sửa thông tin
                </button>
              )}
              <button
                type='button'
                onClick={() => setPicking(true)}
                className='inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-foreground px-4 text-base font-bold text-background hover:opacity-90'
              >
                <ArrowLeftRight className='h-5 w-5' aria-hidden='true' />
                Đổi gian
              </button>
              <button
                type='button'
                onClick={() => setConfirm({ kind: 'release' })}
                className='inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-red-700 px-4 text-base font-semibold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950'
              >
                <Trash2 className='h-5 w-5' aria-hidden='true' />
                Xóa đăng ký
              </button>
            </footer>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!confirm}
        onOpenChange={(next) => {
          if (!next && !pending) setConfirm(null);
        }}
      >
        <AlertDialogContent className='rounded-lg sm:max-w-[460px]'>
          <AlertDialogHeader>
            <AlertDialogTitle className='text-xl'>
              {!target
                ? `Xóa đăng ký gian ${stall.code}?`
                : target.registered
                  ? `Hoán đổi gian ${stall.code} và ${target.code}?`
                  : `Chuyển sang gian ${target.code}?`}
            </AlertDialogTitle>
            <AlertDialogDescription className='text-base'>
              {!target
                ? `${galaStallName(stall)} sẽ không còn trên sơ đồ, ảnh sản phẩm bị gỡ khỏi gian, và doanh nghiệp khác có thể đăng ký gian này ngay. Thao tác này không khôi phục được.`
                : target.registered
                  ? `${galaStallName(stall)} sang gian ${target.code}, ${galaStallName(target)} sang gian ${stall.code}. Liên hệ và ảnh sản phẩm đi theo từng doanh nghiệp.`
                  : `${galaStallName(stall)} cùng liên hệ và ảnh sản phẩm chuyển sang gian ${target.code} (${galaStallPlaceLabel(target).toLowerCase()}). Gian ${stall.code} trống lại để doanh nghiệp khác đăng ký.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className='grid gap-3'>
            {target ? (
              <button
                type='button'
                onClick={() => void handleChange(target)}
                disabled={pending}
                className='min-h-14 rounded-xl bg-foreground px-5 text-lg font-bold text-background transition hover:opacity-90 disabled:opacity-50'
              >
                {change.isPending
                  ? 'Đang đổi…'
                  : target.registered
                    ? 'Hoán đổi hai gian'
                    : `Chuyển sang ${target.code}`}
              </button>
            ) : (
              <button
                type='button'
                onClick={() => void handleRelease()}
                disabled={pending}
                className='min-h-14 rounded-xl bg-red-700 px-5 text-lg font-bold text-white transition hover:bg-red-800 disabled:opacity-50'
              >
                {release.isPending ? 'Đang xóa…' : 'Xóa đăng ký'}
              </button>
            )}
            <AlertDialogCancel
              disabled={pending}
              className='mt-0 min-h-12 rounded-xl text-base font-semibold'
            >
              {target ? 'Chọn gian khác' : 'Giữ lại'}
            </AlertDialogCancel>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
