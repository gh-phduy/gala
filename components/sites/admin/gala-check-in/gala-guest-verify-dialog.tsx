'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Pencil,
  RotateCcw,
  ScanText,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  useConfirmGalaCheckIn,
  useFillGalaActaPhones,
  useUndoGalaCheckIn,
} from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import type { GalaAdminGuest } from '@/types/admin/gala-check-in.type';
import {
  formatGalaSeat,
  formatGalaTime,
  GalaGuestPhoto,
  maskGalaPhone,
} from './gala-guest-display';
import { GalaReleaseSeatDialog } from './gala-release-seat-dialog';
import { GalaLetterDialog } from './gala-letter-dialog';

/** Nút xác nhận nằm ở chân hộp thoại, ngoài thẻ form. */
const FORM_ID = 'gala-verify-form';

interface GalaGuestVerifyDialogProps {
  guest: GalaAdminGuest;
  lookupPhone: string;
  onClose: () => void;
  onConfirmed: (guest: GalaAdminGuest) => void;
  /** Super admin mới được đổi và xóa chỗ; máy chủ kiểm lại vai trò. */
  canManageSeat: boolean;
  onChangeSeat: (guest: GalaAdminGuest) => void;
}

function unlockAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  } catch {
    return null;
  }
}

function playSuccessChime(existingCtx?: AudioContext | null) {
  try {
    const ctx = existingCtx || unlockAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const notes = [880, 1174.66]; // A5 -> D6 crisp chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.25);
    });
  } catch {
    // ignore audio errors
  }
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([80, 40, 80]);
    }
  } catch {
    // ignore vibrate errors
  }
}

export function GalaGuestVerifyDialog({
  guest: initialGuest,
  lookupPhone,
  onClose,
  onConfirmed,
  canManageSeat,
  onChangeSeat,
}: GalaGuestVerifyDialogProps) {
  // Bổ sung từ thư mời trả về khách mới nhất; hiện luôn mà không cần mở lại.
  const [guest, setGuest] = useState(initialGuest);
  // Sửa "Khách mời của": gõ tay hoặc đọc từ ảnh thư mời.
  const [letterMode, setLetterMode] = useState<'letter' | 'manual' | null>(
    null,
  );
  const [isReleasing, setIsReleasing] = useState(false);
  const [typedPhone, setTypedPhone] = useState('');
  const confirmMutation = useConfirmGalaCheckIn();
  const undoMutation = useUndoGalaCheckIn();

  const seatLabel = formatGalaSeat(guest);
  const hasPhone = Boolean(guest.phoneNumber);

  // Có mã VN mà chưa có SĐT: tự hỏi ACTA một lần khi mở khách (Super admin).
  const fillPhone = useFillGalaActaPhones();
  const askedSeatRef = useRef<string | null>(null);
  const canFillPhone =
    canManageSeat && !hasPhone && Boolean(guest.actaCode) && !guest.checkedIn;
  useEffect(() => {
    if (!canFillPhone || askedSeatRef.current === guest.seatId) return;
    askedSeatRef.current = guest.seatId;
    fillPhone.mutate(guest.seatId, {
      onSuccess: (res) => {
        if (res.guest?.phoneNumber) {
          setGuest(res.guest);
          toast.success(`Đã lấy SĐT của ${res.guest.fullName} từ ACTA.`);
        }
      },
    });
  }, [canFillPhone, guest.seatId, fillPhone]);
  const phoneNotOnActa =
    canFillPhone && fillPhone.isSuccess && !fillPhone.data?.guest?.phoneNumber;
  // Mở từ danh sách hoặc sơ đồ thì chưa nhập số: phải nhập theo thiệp ở đây.
  const needsPhone = hasPhone && !lookupPhone && !guest.checkedIn;
  const phoneNumber = lookupPhone || typedPhone.trim();
  const isPending = confirmMutation.isPending || undoMutation.isPending;

  const handleConfirm = async (e: FormEvent) => {
    e.preventDefault();
    // SĐT không bắt buộc: gõ thì máy chủ đối chiếu, bỏ trống vẫn xác nhận được.
    if (isPending) return;
    const audioCtx = unlockAudioContext();
    try {
      const res = await confirmMutation.mutateAsync({
        seatId: guest.seatId,
        phoneNumber: phoneNumber || undefined,
        guestKey: guest.guestKey,
      });
      playSuccessChime(audioCtx);
      onConfirmed(res.guest);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Chưa xác nhận được. Vui lòng thử lại.',
      );
    }
  };

  const handleUndo = async () => {
    try {
      await undoMutation.mutateAsync({
        seatId: guest.seatId,
        guestKey: guest.guestKey,
      });
      toast.success(`Đã hoàn tác có mặt của ${guest.fullName}`);
      onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Không thể hoàn tác lúc này.',
      );
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isPending) onClose();
      }}
    >
      <DialogContent
        className='flex flex-col gap-0 outline-none overflow-hidden p-0 max-sm:inset-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0 sm:max-h-[94dvh] sm:max-w-[480px] sm:p-0'
        onOpenAutoFocus={(e) => {
          // Không chọn sẵn nút xác nhận: gõ xong số rồi bấm Enter theo thói quen
          // không được xác nhận khách khi chưa so ảnh.
          e.preventDefault();
          if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus();
        }}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader className='shrink-0 flex-row items-center gap-2 border-b border-border py-2 pl-4 pr-2 sm:pl-6'>
          <DialogTitle className='flex-1 text-xl leading-snug'>
            {guest.checkedIn ? 'Khách đã có mặt' : 'Có đúng khách này không?'}
          </DialogTitle>
          <button
            type='button'
            onClick={onClose}
            disabled={isPending}
            aria-label='Đóng'
            className='inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full hover:bg-muted disabled:opacity-50'
          >
            <X className='h-6 w-6' aria-hidden='true' />
          </button>
        </DialogHeader>

        <div className='min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6'>
          <DialogDescription className='text-center text-base leading-snug'>
            {guest.checkedIn
              ? `Đã xác nhận lúc ${formatGalaTime(guest.checkedInAt)}${
                  guest.checkedInByName ? `, bởi ${guest.checkedInByName}` : ''
                }. Kiểm tra kỹ nếu có người dùng lại thiệp này.`
              : 'So ảnh này với thiệp và người trước mặt.'}
          </DialogDescription>

          <form
            id={FORM_ID}
            onSubmit={handleConfirm}
            className='flex flex-col gap-4'
          >
            {/* Màn hình thấp: đặt ảnh cạnh tên để ô nhập số không bị khuất. */}
            <div className='flex flex-col items-center gap-2.5 text-center [@media(max-height:720px)]:flex-row [@media(max-height:720px)]:gap-4 [@media(max-height:720px)]:text-left'>
              <GalaGuestPhoto
                guest={guest}
                className={`aspect-[4/5] h-[clamp(11rem,36dvh,18rem)] [@media(max-height:720px)]:h-[clamp(9rem,26dvh,12rem)] rounded-2xl border-4 text-5xl ${
                  guest.checkedIn ? 'border-emerald-500' : 'border-amber-400'
                }`}
              />
              <div className='min-w-0 space-y-2.5'>
                <p className='text-2xl font-bold leading-tight'>
                  {guest.fullName}
                </p>
                <p
                  className={`inline-block whitespace-nowrap rounded-full px-3 py-1.5 text-lg font-bold sm:px-4 sm:text-xl [@media(min-height:721px)]:text-xl ${
                    guest.checkedIn
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-100 text-amber-950'
                  }`}
                >
                  {seatLabel}
                </p>
              </div>
            </div>

            {needsPhone && (
              <div>
                <label
                  htmlFor='gala-verify-phone'
                  className='text-lg font-semibold'
                >
                  Số điện thoại trên thiệp
                  <span className='text-base font-normal text-muted-foreground'>
                    {' '}
                    · không bắt buộc
                  </span>
                </label>
                <input
                  id='gala-verify-phone'
                  type='tel'
                  inputMode='tel'
                  autoComplete='off'
                  maxLength={20}
                  value={typedPhone}
                  onChange={(e) => setTypedPhone(e.target.value)}
                  placeholder='09xx xxx xxx'
                  className='mt-1.5 h-16 w-full rounded-xl border-2 border-input bg-background px-4 text-2xl font-bold tabular-nums outline-none focus:border-emerald-600'
                />
              </div>
            )}

            {!guest.checkedIn && !hasPhone && (
              <p className='flex gap-2.5 rounded-xl bg-amber-100 p-3.5 text-base text-amber-950'>
                <AlertTriangle
                  className='mt-0.5 h-5 w-5 shrink-0'
                  aria-hidden='true'
                />
                <span>
                  Hệ thống chưa có số của khách này. Đối chiếu kỹ ảnh, họ tên
                  {guest.isExternalGuest ? '' : ' và mã ACTA'} trước khi xác
                  nhận.
                </span>
              </p>
            )}
          </form>

          <dl className='grid grid-cols-2 divide-x divide-border rounded-xl border border-border text-center'>
            <div className='px-2 py-3'>
              <dt className='text-sm text-muted-foreground'>Số điện thoại</dt>
              <dd className='text-lg font-bold tabular-nums'>
                {!hasPhone
                  ? fillPhone.isPending
                    ? 'Đang lấy từ ACTA…'
                    : 'Chưa có'
                  : needsPhone
                    ? maskGalaPhone(guest.phoneNumber)
                    : guest.phoneNumber}
              </dd>
              {phoneNotOnActa && (
                <dd className='text-xs text-muted-foreground'>
                  Tài khoản ACTA cũng chưa có số
                </dd>
              )}
              {lookupPhone && hasPhone && !guest.checkedIn && (
                <dd className='flex items-center justify-center gap-1 text-sm font-semibold text-emerald-700 dark:text-emerald-300'>
                  <CheckCircle2 className='h-4 w-4' aria-hidden='true' />
                  Khớp hệ thống
                </dd>
              )}
            </div>
            <div className='px-2 py-3'>
              <dt className='text-sm text-muted-foreground'>Mã ACTA</dt>
              <dd className='text-lg font-bold'>
                {guest.isExternalGuest
                  ? 'Khách ngoài'
                  : guest.actaCode || 'Chưa có'}
              </dd>
            </div>
          </dl>

          <section
            aria-label='Thông tin thư mời'
            className='flex items-center gap-3 rounded-xl border border-border px-3 py-2.5'
          >
            <div className='min-w-0 flex-1'>
              <p className='text-sm text-muted-foreground'>Khách mời của</p>
              <p
                className={`text-base font-bold leading-snug ${
                  guest.invitedBy ? '' : 'font-normal text-muted-foreground'
                }`}
              >
                {guest.invitedBy || 'Chưa có'}
              </p>
              {(guest.jobTitle || guest.company) && (
                <p className='truncate text-sm text-muted-foreground'>
                  {[guest.jobTitle, guest.company].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
            {canManageSeat && (
              <div className='flex shrink-0 flex-col gap-1.5 sm:flex-row'>
                <button
                  type='button'
                  onClick={() => setLetterMode('manual')}
                  disabled={isPending}
                  className='inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold hover:bg-muted disabled:opacity-50'
                >
                  <Pencil className='h-4 w-4' aria-hidden='true' />
                  {guest.invitedBy ? 'Sửa tay' : 'Điền tay'}
                </button>
                <button
                  type='button'
                  onClick={() => setLetterMode('letter')}
                  disabled={isPending}
                  className='inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-amber-400 px-3 text-sm font-semibold text-amber-950 hover:bg-amber-50 disabled:opacity-50 dark:text-amber-100 dark:hover:bg-amber-950'
                >
                  <ScanText className='h-4 w-4' aria-hidden='true' />
                  Từ thư mời
                </button>
              </div>
            )}
          </section>

          {canManageSeat && (
            <section
              aria-labelledby='gala-manage-seat'
              className='border-t border-border pt-4'
            >
              <h3 id='gala-manage-seat' className='text-base font-semibold'>
                Quản lý chỗ ngồi
              </h3>
              <div className='mt-2.5 grid grid-cols-2 gap-3'>
                <button
                  type='button'
                  onClick={() => onChangeSeat(guest)}
                  disabled={isPending}
                  className='inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-sky-700 px-3 text-base font-semibold text-sky-800 hover:bg-sky-50 disabled:opacity-50 dark:text-sky-200 dark:hover:bg-sky-950'
                >
                  <ArrowLeftRight className='h-4 w-4' aria-hidden='true' />
                  Đổi chỗ
                </button>
                <button
                  type='button'
                  onClick={() => setIsReleasing(true)}
                  disabled={isPending || guest.checkedIn}
                  className='inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-red-700 px-3 text-base font-semibold text-red-800 hover:bg-red-50 disabled:opacity-50 dark:text-red-200 dark:hover:bg-red-950'
                >
                  <Trash2 className='h-4 w-4' aria-hidden='true' />
                  Xóa chỗ
                </button>
              </div>
              {guest.checkedIn && (
                <p className='mt-2 text-sm text-muted-foreground'>
                  Muốn xóa chỗ, hãy hoàn tác có mặt trước.
                </p>
              )}
            </section>
          )}
        </div>

        <footer className='grid shrink-0 gap-2.5 border-t border-border bg-background px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 sm:px-6'>
          {guest.checkedIn ? (
            <div className='grid grid-cols-2 gap-3'>
              <button
                type='button'
                onClick={handleUndo}
                disabled={isPending}
                className='inline-flex min-h-14 items-center justify-center gap-2 rounded-xl border border-border px-3 text-lg font-semibold hover:bg-muted disabled:opacity-50'
              >
                <RotateCcw className='h-5 w-5' aria-hidden='true' />
                Hoàn tác
              </button>
              <button
                type='button'
                onClick={onClose}
                disabled={isPending}
                className='min-h-14 rounded-xl bg-foreground px-3 text-lg font-semibold text-background disabled:opacity-50'
              >
                Đóng
              </button>
            </div>
          ) : (
            <>
              <button
                type='submit'
                form={FORM_ID}
                disabled={isPending}
                className='inline-flex min-h-16 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-lg font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50'
              >
                <CheckCircle2 className='h-6 w-6 shrink-0' aria-hidden='true' />
                {confirmMutation.isPending
                  ? 'Đang xác nhận…'
                  : 'Đúng khách, xác nhận có mặt'}
              </button>
              <button
                type='button'
                onClick={onClose}
                disabled={isPending}
                className='min-h-12 w-full rounded-xl border border-border text-base font-semibold hover:bg-muted disabled:opacity-50'
              >
                Không khớp, quay lại
              </button>
            </>
          )}
        </footer>

        {isReleasing && (
          <GalaReleaseSeatDialog
            guest={guest}
            onClose={() => setIsReleasing(false)}
            onReleased={onClose}
          />
        )}
        {letterMode && (
          <GalaLetterDialog
            guest={guest}
            mode={letterMode}
            onClose={() => setLetterMode(null)}
            onSaved={setGuest}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
