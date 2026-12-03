'use client';

import { useState, type ReactNode } from 'react';
import { CheckCircle2, ChevronDown, Loader2, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  useApplyGalaSeatSync,
  useGalaSeatSyncPreview,
} from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import type {
  ApplyGalaSeatSyncPayload,
  GalaSeatSyncField,
  GalaSeatSyncNewGuest,
  GalaSeatSyncPreview,
  GalaSeatSyncReview,
  GalaSeatSyncReviewReason,
  GalaStallSyncField,
  GalaStallSyncPreview,
  GalaStallSyncStall,
} from '@/types/admin/gala-check-in.type';
import { formatGalaSeat, GalaGuestPhoto } from './gala-guest-display';

const FIELD_LABELS: Record<GalaSeatSyncField, string> = {
  phone: 'số điện thoại',
  email: 'email',
  userId: 'liên kết tài khoản',
  photoKey: 'ảnh mới',
  actaCode: 'mã ACTA',
  company: 'công ty',
  jobTitle: 'chức danh',
  province: 'tỉnh thành',
};

const REVIEW_GROUPS: Array<{
  reason: GalaSeatSyncReviewReason;
  title: string;
  describe: (review: GalaSeatSyncReview) => string;
}> = [
  {
    reason: 'SEAT_TAKEN',
    title: 'Ghế đã có khách khác',
    describe: ({ other }) =>
      `Bên mình đang là ${other?.fullName ?? 'khách khác'}`,
  },
  {
    reason: 'ALREADY_SEATED',
    title: 'Khách đang ngồi ghế khác',
    describe: ({ other }) =>
      other ? `Bên mình đang ở ${formatGalaSeat(other)}` : '',
  },
  {
    reason: 'REMOVED_AT_SOURCE',
    title: 'Web Đại hội không còn khách này',
    describe: () => 'Bên mình vẫn giữ chỗ',
  },
  {
    reason: 'ACCOUNT_NAME_MISMATCH',
    title: 'Mã ACTA đúng nhưng tên khác',
    describe: ({ accountName }) => `Tên tài khoản: ${accountName ?? ''}`,
  },
];

function formatTables(tables: number[]): string {
  const sorted = [...tables].sort((a, b) => a - b);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const isRange = sorted.length > 2 && last - first === sorted.length - 1;
  return `Bàn ${isRange ? `${first} đến ${last}` : sorted.join(', ')}`;
}

/** Super admin xem trước dữ liệu từ web Đại hội cũ, chọn khách, rồi mới ghi. */
export function GalaSeatSyncDialog({ onClose }: { onClose: () => void }) {
  const preview = useGalaSeatSyncPreview();
  const applySync = useApplyGalaSeatSync();
  const isBusy = preview.isFetching || applySync.isPending;

  const handleApply = async (payload: ApplyGalaSeatSyncPayload) => {
    try {
      const res = await applySync.mutateAsync(payload);
      const parts = [
        res.addedGuests > 0 && `thêm ${res.addedGuests} khách`,
        res.updated > 0 && `bổ sung ${res.updated} khách`,
        res.addedSeats > 0 && `thêm ${res.addedSeats} ghế`,
        res.claimedStalls > 0 &&
          `${res.claimedStalls} gian hàng có doanh nghiệp mới`,
        res.addedStalls > 0 && `thêm ${res.addedStalls} gian hàng`,
        res.updatedStalls > 0 && `bổ sung ${res.updatedStalls} gian hàng`,
      ].filter(Boolean);
      toast.success(`Đã đồng bộ: ${parts.join(', ')}.`);
      onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Chưa đồng bộ được. Vui lòng thử lại.',
      );
      // Bản đang xem có thể đã cũ: lấy bản mới để kiểm tra lại.
      void preview.refetch();
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !applySync.isPending) onClose();
      }}
    >
      <DialogContent
        className='flex flex-col gap-0 overflow-hidden p-0 outline-none max-sm:inset-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0 sm:max-h-[90dvh] sm:max-w-2xl sm:p-0'
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus();
        }}
      >
        <DialogHeader className='shrink-0 flex-row items-center gap-2 border-b border-border py-2 pl-4 pr-2 sm:pl-6'>
          <div className='min-w-0 flex-1'>
            <DialogTitle className='text-xl leading-snug'>
              Lấy chỗ ngồi từ web Đại hội
            </DialogTitle>
            <DialogDescription className='text-sm'>
              Bản xem trước, chưa lưu gì.
            </DialogDescription>
          </div>
          <button
            type='button'
            onClick={onClose}
            disabled={applySync.isPending}
            aria-label='Đóng'
            className='inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full hover:bg-muted disabled:opacity-50'
          >
            <X className='h-6 w-6' aria-hidden='true' />
          </button>
        </DialogHeader>

        {preview.isFetching ? (
          <div
            role='status'
            className='flex flex-1 flex-col items-center justify-center gap-4 px-6 py-20 text-center text-base'
          >
            <Loader2 className='h-9 w-9 animate-spin' aria-hidden='true' />
            Đang lấy dữ liệu và đối chiếu…
          </div>
        ) : preview.isError || !preview.data ? (
          <div
            role='alert'
            className='flex flex-1 flex-col items-center justify-center gap-5 px-6 py-16 text-center text-base'
          >
            <p>
              {preview.error instanceof Error
                ? preview.error.message
                : 'Chưa lấy được dữ liệu. Vui lòng thử lại.'}
            </p>
            <button
              type='button'
              onClick={() => void preview.refetch()}
              className='inline-flex min-h-12 items-center gap-2 rounded-xl border border-border px-6 font-semibold hover:bg-muted'
            >
              <RefreshCw className='h-5 w-5' aria-hidden='true' />
              Thử lại
            </button>
          </div>
        ) : (
          // Dữ liệu mới thì bỏ các lựa chọn cũ: ghế đó có thể đã là người khác.
          <SyncReview
            key={preview.data.previewKey}
            preview={preview.data}
            isBusy={isBusy}
            isApplying={applySync.isPending}
            onApply={(payload) => void handleApply(payload)}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SyncReview({
  preview,
  isBusy,
  isApplying,
  onApply,
  onClose,
}: {
  preview: GalaSeatSyncPreview;
  isBusy: boolean;
  isApplying: boolean;
  onApply: (payload: ApplyGalaSeatSyncPayload) => void;
  onClose: () => void;
}) {
  const { newGuests, updates, reviews, newTables, newSeatCount, stalls } =
    preview;
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        newGuests
          .filter((guest) => !guest.possibleDuplicate)
          .map((guest) => guest.seatId),
      ),
  );
  const toggle = (seatId: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (!next.delete(seatId)) next.add(seatId);
      return next;
    });

  const sureGuests = newGuests.filter((guest) => !guest.possibleDuplicate);
  const unsureGuests = newGuests.filter((guest) => guest.possibleDuplicate);
  const changes = [
    chosen.size > 0 && `thêm ${chosen.size} khách`,
    updates.length > 0 && `bổ sung ${updates.length} khách`,
    newSeatCount > 0 && `thêm ${newSeatCount} ghế`,
    stalls.claims.length > 0 &&
      `nhận ${stalls.claims.length} doanh nghiệp vào gian hàng`,
    stalls.newCount > 0 && `thêm ${stalls.newCount} gian hàng`,
    stalls.updates.length > 0 && `bổ sung ${stalls.updates.length} gian hàng`,
  ].filter(Boolean);
  const stallsInSync =
    stalls.claims.length === 0 &&
    stalls.newCount === 0 &&
    stalls.updates.length === 0;
  const isInSync =
    newGuests.length === 0 &&
    updates.length === 0 &&
    newSeatCount === 0 &&
    stallsInSync;

  return (
    <>
      <div className='min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6'>
        <p className='text-base'>
          Web Đại hội đang có <strong>{preview.source.registered} khách</strong>{' '}
          trên {preview.source.totalSeats} ghế. {preview.unchanged} khách đã
          khớp.{' '}
          <strong>
            {preview.source.registeredStalls}/{preview.source.totalStalls} gian
            hàng
          </strong>{' '}
          có doanh nghiệp.
        </p>

        {isInSync && (
          <p className='flex items-center gap-3 rounded-xl bg-emerald-50 p-4 text-base font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100'>
            <CheckCircle2 className='h-6 w-6 shrink-0' aria-hidden='true' />
            Không có dữ liệu mới để đồng bộ.
          </p>
        )}

        {sureGuests.length > 0 && (
          <Section
            title={`Khách mới (${sureGuests.length})`}
            note='Bỏ chọn khách không muốn thêm, ví dụ khách đã bị xóa chỗ.'
          >
            <GuestChoices
              guests={sureGuests}
              chosen={chosen}
              disabled={isBusy}
              onToggle={toggle}
            />
          </Section>
        )}

        {unsureGuests.length > 0 && (
          <Section
            title={`Có thể bị trùng (${unsureGuests.length})`}
            note='Chỉ chọn khi chắc chắn đây là hai người khác nhau.'
          >
            <GuestChoices
              guests={unsureGuests}
              chosen={chosen}
              disabled={isBusy}
              onToggle={toggle}
            />
          </Section>
        )}

        {newSeatCount > 0 && (
          <Section
            title={`Ghế mới (${newSeatCount})`}
            note={`${formatTables(newTables)}. Khách có thể đặt các ghế trống này ngay sau khi đồng bộ.`}
          />
        )}

        {updates.length > 0 && (
          <Collapsible title={`Bổ sung cho khách đã có (${updates.length})`}>
            {updates.map((update) => (
              <SeatLine key={update.seatId} seat={update}>
                Thêm{' '}
                {update.fields.map((field) => FIELD_LABELS[field]).join(', ')}
              </SeatLine>
            ))}
          </Collapsible>
        )}

        {reviews.length > 0 && (
          <Section
            title={`Cần xem lại (${reviews.length})`}
            note='Hệ thống không tự sửa các trường hợp này.'
          >
            <div className='space-y-2.5'>
              {REVIEW_GROUPS.map(({ reason, title, describe }) => {
                const items = reviews.filter((item) => item.reason === reason);
                if (items.length === 0) return null;
                return (
                  <Collapsible
                    key={reason}
                    title={`${title} (${items.length})`}
                  >
                    {items.map((item) => (
                      <SeatLine key={item.seatId} seat={item}>
                        {describe(item)}
                      </SeatLine>
                    ))}
                  </Collapsible>
                );
              })}
            </div>
          </Section>
        )}

        <StallReview stalls={stalls} />

        {preview.withoutPhone > 0 && (
          <p className='text-base text-muted-foreground'>
            Tính cả khách mới, {preview.withoutPhone} khách chưa có số điện
            thoại trong hệ thống. Khi đón, hãy tìm theo tên và đối chiếu ảnh.
          </p>
        )}
      </div>

      <footer className='shrink-0 space-y-2.5 border-t border-border bg-background px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 sm:px-6'>
        {!isInSync && (
          <p className='text-balance text-center text-base' aria-live='polite'>
            {changes.length > 0
              ? `Sẽ ${changes.join(', ')}.`
              : 'Chưa chọn khách nào.'}
          </p>
        )}
        <div className='flex gap-2.5'>
          <button
            type='button'
            onClick={onClose}
            disabled={isApplying}
            className={`min-h-14 rounded-xl border border-border px-6 text-base font-semibold hover:bg-muted disabled:opacity-50 ${
              isInSync ? 'flex-1' : ''
            }`}
          >
            {isInSync ? 'Đóng' : 'Thôi'}
          </button>
          {!isInSync && (
            <button
              type='button'
              disabled={isBusy || changes.length === 0}
              onClick={() =>
                onApply({
                  previewKey: preview.previewKey,
                  newGuestSeatIds: Array.from(chosen),
                })
              }
              className='min-h-14 flex-1 rounded-xl bg-emerald-700 px-5 text-lg font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50'
            >
              {isApplying ? 'Đang đồng bộ…' : 'Đồng bộ'}
            </button>
          )}
        </div>
      </footer>
    </>
  );
}

const STALL_FIELD_LABELS: Record<GalaStallSyncField, string> = {
  contactName: 'người liên hệ',
  website: 'website',
  description: 'mô tả',
  images: 'ảnh sản phẩm',
};

/** Gian hàng: thêm và nhận doanh nghiệp khi bên mình còn trống, không ghi đè. */
function StallReview({ stalls }: { stalls: GalaStallSyncPreview }) {
  return (
    <>
      {stalls.claims.length > 0 && (
        <Section
          title={`Gian hàng có doanh nghiệp mới (${stalls.claims.length})`}
          note='Gian đang trống bên mình sẽ nhận doanh nghiệp và ảnh từ web Đại hội.'
        >
          <ul className='divide-y divide-border rounded-xl border border-border px-4'>
            {stalls.claims.map((stall) => (
              <StallLine key={stall.stallId} stall={stall}>
                {stall.imageCount > 0
                  ? `${stall.imageCount} ảnh sản phẩm`
                  : 'Chưa có ảnh sản phẩm'}
              </StallLine>
            ))}
          </ul>
        </Section>
      )}

      {stalls.newCount > 0 && (
        <Section
          title={`Gian hàng mới (${stalls.newCount})`}
          note='Web Đại hội có thêm vị trí gian hàng; sơ đồ sẽ hiện thêm các gian này.'
        />
      )}

      {stalls.updates.length > 0 && (
        <Collapsible
          title={`Bổ sung cho gian hàng đã có (${stalls.updates.length})`}
        >
          {stalls.updates.map((stall) => (
            <StallLine key={stall.stallId} stall={stall}>
              Thêm{' '}
              {stall.fields
                .map((field) => STALL_FIELD_LABELS[field])
                .join(', ')}
            </StallLine>
          ))}
        </Collapsible>
      )}

      {stalls.reviews.length > 0 && (
        <Collapsible title={`Gian hàng cần xem lại (${stalls.reviews.length})`}>
          {stalls.reviews.map((stall) => (
            <StallLine key={stall.stallId} stall={stall}>
              {stall.reason === 'STALL_TAKEN'
                ? `Web Đại hội ghi ${stall.sourceCompany}. Bên mình giữ nguyên.`
                : 'Web Đại hội đã để trống gian này. Bên mình giữ nguyên.'}
            </StallLine>
          ))}
        </Collapsible>
      )}
    </>
  );
}

function StallLine({
  stall,
  children,
}: {
  stall: GalaStallSyncStall;
  children: ReactNode;
}) {
  return (
    <li className='py-2.5 text-base leading-snug'>
      <span className='font-semibold'>Gian {stall.code}</span>
      {stall.company && `, ${stall.company}`}
      <span className='block text-muted-foreground'>{children}</span>
    </li>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children?: ReactNode;
}) {
  return (
    <section className='space-y-3'>
      <div>
        <h3 className='text-lg font-bold leading-snug'>{title}</h3>
        <p className='text-base text-muted-foreground'>{note}</p>
      </div>
      {children}
    </section>
  );
}

function GuestChoices({
  guests,
  chosen,
  disabled,
  onToggle,
}: {
  guests: GalaSeatSyncNewGuest[];
  chosen: ReadonlySet<string>;
  disabled: boolean;
  onToggle: (seatId: string) => void;
}) {
  return (
    <ul className='space-y-2'>
      {guests.map((guest) => (
        <li key={guest.seatId}>
          <label className='flex cursor-pointer items-center gap-3 rounded-xl border border-border p-3 hover:bg-muted has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50 dark:has-[:checked]:bg-emerald-950'>
            <input
              type='checkbox'
              checked={chosen.has(guest.seatId)}
              disabled={disabled}
              onChange={() => onToggle(guest.seatId)}
              className='h-6 w-6 shrink-0 accent-emerald-700'
            />
            <GalaGuestPhoto guest={guest} className='h-16 w-12 rounded-lg' />
            <span className='min-w-0 flex-1 text-base leading-snug'>
              <span className='block font-bold'>{guest.fullName}</span>
              <span className='block'>
                {formatGalaSeat(guest)}
                {guest.actaCode && `, ${guest.actaCode}`}
              </span>
              {guest.possibleDuplicate ? (
                <span className='block font-semibold text-amber-800 dark:text-amber-300'>
                  Giống {guest.possibleDuplicate.fullName} ở{' '}
                  {formatGalaSeat(guest.possibleDuplicate)}
                </span>
              ) : (
                <span className='block text-muted-foreground'>
                  {guest.hasPhone
                    ? 'Đã tìm thấy số điện thoại'
                    : 'Chưa có số điện thoại'}
                </span>
              )}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function Collapsible({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className='group rounded-xl border border-border'>
      <summary className='flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-2 text-base font-semibold hover:bg-muted [&::-webkit-details-marker]:hidden'>
        {title}
        <ChevronDown
          className='h-5 w-5 shrink-0 transition-transform group-open:rotate-180'
          aria-hidden='true'
        />
      </summary>
      <ul className='divide-y divide-border border-t border-border px-4'>
        {children}
      </ul>
    </details>
  );
}

function SeatLine({
  seat,
  children,
}: {
  seat: { fullName: string; tableNo: number; seatNo: number };
  children: ReactNode;
}) {
  return (
    <li className='py-2.5 text-base leading-snug'>
      <span className='font-semibold'>{seat.fullName}</span>,{' '}
      {formatGalaSeat(seat)}
      <span className='block text-muted-foreground'>{children}</span>
    </li>
  );
}
