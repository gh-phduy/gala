'use client';

import { useState, type ReactNode } from 'react';
import { Crown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  useLoadGalaGuest,
  useSaveGalaTableRep,
} from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import type {
  GalaAdminTableRep,
  GalaPublicLayoutTable,
} from '@/types/admin/gala-check-in.type';
import { GalaGuestPhoto } from './gala-guest-display';

interface GalaTableRepDialogProps {
  table: GalaPublicLayoutTable;
  /** Bản đầy đủ (có SĐT, ghi chú); chưa tải xong hoặc chưa có đại diện thì null. */
  rep: GalaAdminTableRep | null;
  onClose: () => void;
}

const INPUT =
  'h-12 w-full rounded-xl border border-input bg-background px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring';

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className='grid gap-1.5'>
      <label htmlFor={id} className='text-sm font-semibold'>
        {label}
        {hint && (
          <span className='font-normal text-muted-foreground'> · {hint}</span>
        )}
      </label>
      {children}
    </div>
  );
}

function formatUpdated(rep: GalaAdminTableRep): string {
  const at = new Date(rep.updatedAt).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
  return rep.updatedByName
    ? `${rep.updatedByName} cập nhật ${at}`
    : `Cập nhật ${at}`;
}

/** Super admin điền đại diện bàn: chọn nhanh một khách tại bàn hoặc gõ tay. */
export function GalaTableRepDialog({
  table,
  rep,
  onClose,
}: GalaTableRepDialogProps) {
  const saveRep = useSaveGalaTableRep();
  const loadGuest = useLoadGalaGuest();
  const tableLabel = `Bàn ${String(table.no).padStart(2, '0')}`;
  const guests = table.seats.filter((seat) => seat.registered);

  const [form, setForm] = useState({
    name: rep?.name ?? '',
    jobTitle: rep?.jobTitle ?? '',
    company: rep?.company ?? '',
    phone: rep?.phone ?? '',
    note: rep?.note ?? '',
  });
  const [seatId, setSeatId] = useState<string | null>(
    rep?.seatId && guests.some((seat) => seat.id === rep.seatId)
      ? rep.seatId
      : null,
  );
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const busy = saveRep.isPending;

  const pickGuest = async (id: string) => {
    if (id === seatId) {
      setSeatId(null);
      return;
    }
    const seat = guests.find((item) => item.id === id);
    if (!seat) return;
    setSeatId(id);
    setForm((prev) => ({
      ...prev,
      name: seat.name,
      jobTitle: seat.jobTitle ?? prev.jobTitle,
      company: seat.company ?? prev.company,
    }));
    // SĐT không có trong sơ đồ: lấy từ hồ sơ khách.
    try {
      const { guest } = await loadGuest.mutateAsync(id);
      setForm((prev) => ({
        ...prev,
        name: guest.fullName || prev.name,
        jobTitle: guest.jobTitle || prev.jobTitle,
        company: guest.company || prev.company,
        phone: guest.phoneNumber || prev.phone,
      }));
    } catch {
      // Vẫn dùng được tên trên sơ đồ; SĐT gõ tay.
    }
  };

  const submit = async (clear = false) => {
    const name = clear ? '' : form.name.trim();
    if (!clear && !name) {
      toast.error('Vui lòng nhập họ tên người đại diện.');
      return;
    }
    try {
      await saveRep.mutateAsync({
        tableNo: table.no,
        name,
        jobTitle: form.jobTitle,
        company: form.company,
        phone: form.phone,
        note: form.note,
        ...(seatId && !clear ? { seatId } : {}),
      });
      toast.success(
        clear
          ? `Đã xóa đại diện ${tableLabel}.`
          : `Đã lưu đại diện ${tableLabel}: ${name}.`,
      );
      onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Chưa lưu được. Vui lòng thử lại.',
      );
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className='max-h-[94dvh] overflow-y-auto rounded-2xl sm:max-w-[520px]'>
        <DialogHeader className='text-left'>
          <DialogTitle className='flex items-center gap-2 text-xl'>
            <span className='inline-flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200'>
              <Crown className='h-5 w-5' aria-hidden='true' />
            </span>
            Đại diện {tableLabel}
          </DialogTitle>
          <DialogDescription className='text-sm'>
            Họ tên, chức vụ, doanh nghiệp hiện trên sơ đồ khách xem. SĐT và ghi
            chú chỉ Ban tổ chức thấy.
          </DialogDescription>
        </DialogHeader>

        <form
          className='grid gap-4'
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {guests.length > 0 && (
            <fieldset className='grid gap-2'>
              <legend className='mb-1.5 text-sm font-semibold'>
                Chọn nhanh khách tại bàn
                <span className='font-normal text-muted-foreground'>
                  {' '}
                  · không bắt buộc
                </span>
              </legend>
              <div className='flex flex-wrap gap-2'>
                {guests.map((seat) => {
                  const active = seat.id === seatId;
                  return (
                    <button
                      key={seat.id}
                      type='button'
                      aria-pressed={active}
                      disabled={busy}
                      onClick={() => void pickGuest(seat.id)}
                      className={`inline-flex max-w-full items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm transition ${
                        active
                          ? 'border-violet-600 bg-violet-50 font-semibold text-violet-900 ring-1 ring-violet-600 dark:bg-violet-950 dark:text-violet-100'
                          : 'border-border hover:bg-muted'
                      }`}
                    >
                      <GalaGuestPhoto
                        guest={{ fullName: seat.name, photoUrl: seat.photoUrl }}
                        className='h-7 w-7 rounded-full text-[11px]'
                      />
                      <span className='truncate'>
                        Ghế {seat.no} · {seat.name}
                      </span>
                      {active && loadGuest.isPending && (
                        <Loader2
                          className='h-3.5 w-3.5 animate-spin'
                          aria-label='Đang lấy SĐT'
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <p className='text-xs text-muted-foreground'>
                {seatId
                  ? 'Đại diện gắn với ghế này; khách sẽ thấy dấu đại diện trên ghế. Bấm lại để bỏ gắn.'
                  : 'Đại diện không ngồi bàn này hoặc chưa đặt chỗ thì gõ tay bên dưới.'}
              </p>
            </fieldset>
          )}

          <Field id='rep-name' label='Họ tên người đại diện'>
            <input
              id='rep-name'
              value={form.name}
              onChange={(e) => set('name')(e.target.value)}
              maxLength={120}
              required
              autoComplete='off'
              placeholder='VD: Nguyễn Văn An'
              className={INPUT}
            />
          </Field>

          <div className='grid gap-4 sm:grid-cols-2'>
            <Field id='rep-job' label='Chức vụ'>
              <input
                id='rep-job'
                value={form.jobTitle}
                onChange={(e) => set('jobTitle')(e.target.value)}
                maxLength={80}
                autoComplete='off'
                placeholder='VD: Giám đốc'
                className={INPUT}
              />
            </Field>
            <Field id='rep-phone' label='Số điện thoại' hint='chỉ BTC thấy'>
              <input
                id='rep-phone'
                type='tel'
                inputMode='tel'
                value={form.phone}
                onChange={(e) => set('phone')(e.target.value)}
                maxLength={30}
                autoComplete='off'
                placeholder='VD: 0901 234 567'
                className={INPUT}
              />
            </Field>
          </div>

          <Field id='rep-company' label='Doanh nghiệp / đơn vị'>
            <input
              id='rep-company'
              value={form.company}
              onChange={(e) => set('company')(e.target.value)}
              maxLength={160}
              autoComplete='off'
              className={INPUT}
            />
          </Field>

          <Field id='rep-note' label='Ghi chú' hint='chỉ BTC thấy'>
            <textarea
              id='rep-note'
              value={form.note}
              onChange={(e) => set('note')(e.target.value)}
              maxLength={300}
              rows={2}
              placeholder='VD: Nhận quà bàn, phát biểu chúc mừng…'
              className={`${INPUT} h-auto min-h-[72px] py-3`}
            />
          </Field>

          {rep && (
            <p className='text-xs text-muted-foreground'>
              {formatUpdated(rep)}
            </p>
          )}

          <div className='grid gap-2 pt-1 sm:grid-cols-[1fr_auto] sm:items-center'>
            <button
              type='submit'
              disabled={busy}
              className='min-h-12 rounded-xl bg-violet-700 px-5 text-base font-bold text-white transition hover:bg-violet-800 disabled:opacity-50'
            >
              {busy ? 'Đang lưu…' : 'Lưu đại diện'}
            </button>
            {rep ? (
              <button
                type='button'
                disabled={busy}
                onClick={() => void submit(true)}
                className='min-h-12 rounded-xl px-4 text-base font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:text-red-300 dark:hover:bg-red-950'
              >
                Xóa đại diện
              </button>
            ) : (
              <button
                type='button'
                disabled={busy}
                onClick={onClose}
                className='min-h-12 rounded-xl border border-border px-4 text-base font-semibold hover:bg-muted'
              >
                Hủy
              </button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
