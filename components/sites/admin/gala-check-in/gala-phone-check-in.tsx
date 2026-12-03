'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Phone, Search, UserX, X } from 'lucide-react';
import { useLookupGalaPhone } from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import type { GalaAdminGuest } from '@/types/admin/gala-check-in.type';
import { formatGalaSeat, GalaGuestPhoto } from './gala-guest-display';

interface GalaPhoneCheckInProps {
  lastConfirmed: GalaAdminGuest | null;
  onSelectGuest: (guest: GalaAdminGuest, phoneNumber: string) => void;
  onOpenLookup: () => void;
}

/**
 * Trạm soát vé. Trang gắn lại component bằng `key` sau mỗi khách, nhờ vậy ô
 * nhập trống và được focus sẵn cho khách tiếp theo.
 */
export function GalaPhoneCheckIn({
  lastConfirmed,
  onSelectGuest,
  onOpenLookup,
}: GalaPhoneCheckInProps) {
  const [phone, setPhone] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const latestLookupRef = useRef('');
  const lookup = useLookupGalaPhone();

  useEffect(() => {
    // Chờ hộp thoại vừa đóng trả focus xong rồi mới nhận lại.
    const id = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      window.clearTimeout(id);
      latestLookupRef.current = '';
    };
  }, []);

  const runLookup = (value: string) => {
    latestLookupRef.current = value;
    lookup.mutate(value, {
      onSuccess: ({ guests }) => {
        // Bỏ qua kết quả về muộn của số đã bị sửa.
        if (latestLookupRef.current !== value) return;
        if (guests.length === 1) onSelectGuest(guests[0], value);
      },
    });
  };

  const handleChange = (value: string) => {
    setPhone(value);
    latestLookupRef.current = '';
    lookup.reset();
    // Đủ 10 số bắt đầu bằng 0 thì tra luôn, đỡ một lần bấm khi khách xếp hàng.
    const compact = value.replace(/[\s\-().]/g, '');
    if (/^0\d{9}$/.test(compact)) runLookup(compact);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (phone.trim() && !lookup.isPending) runLookup(phone.trim());
  };

  const guests = lookup.data?.guests;

  return (
    <div className='space-y-4'>
      {/* Đặt trên ô nhập: bàn phím điện thoại che nửa dưới màn hình. */}
      {lastConfirmed && !phone && (
        <div
          role='status'
          className='flex items-center gap-3.5 rounded-2xl bg-emerald-600 p-4 text-white'
        >
          <CheckCircle2 className='h-10 w-10 shrink-0' aria-hidden='true' />
          <div className='min-w-0'>
            <p className='text-base font-semibold leading-snug'>
              {lastConfirmed.fullName} đã có mặt
            </p>
            <p className='text-xl font-bold leading-snug'>
              Mời vào {formatGalaSeat(lastConfirmed)}
            </p>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className='rounded-2xl border border-border bg-card p-4 sm:p-8'
      >
        <label
          htmlFor='gala-ticket-phone'
          className='block text-xl font-bold leading-snug text-foreground'
        >
          Nhập số điện thoại trên thiệp
        </label>
        <p className='mt-1 text-base leading-snug text-muted-foreground'>
          Đủ 10 số là hệ thống tự tìm khách.
        </p>

        <div className='mt-4 flex flex-col gap-3 sm:flex-row'>
          <div className='relative flex-1'>
            <Phone
              className='pointer-events-none absolute left-3.5 top-1/2 h-6 w-6 -translate-y-1/2 text-muted-foreground'
              aria-hidden='true'
            />
            <input
              ref={inputRef}
              id='gala-ticket-phone'
              type='tel'
              inputMode='tel'
              autoComplete='off'
              maxLength={20}
              value={phone}
              onChange={(e) => handleChange(e.target.value)}
              placeholder='09xx xxx xxx'
              className='h-16 w-full rounded-xl border-2 border-input bg-background pl-12 pr-12 text-2xl font-bold sm:pl-14 sm:pr-14 tabular-nums tracking-wide outline-none placeholder:font-normal placeholder:text-muted-foreground/60 focus:border-emerald-600'
            />
            {phone && (
              <button
                type='button'
                onClick={() => {
                  handleChange('');
                  inputRef.current?.focus();
                }}
                aria-label='Xóa số'
                className='absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted'
              >
                <X className='h-5 w-5' aria-hidden='true' />
              </button>
            )}
          </div>
          <button
            type='submit'
            disabled={!phone.trim() || lookup.isPending}
            className='inline-flex h-14 items-center justify-center gap-2 rounded-xl bg-emerald-600 sm:h-16 px-8 text-lg font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50'
          >
            {lookup.isPending ? (
              <Loader2 className='h-5 w-5 animate-spin' aria-hidden='true' />
            ) : (
              <Search className='h-5 w-5' aria-hidden='true' />
            )}
            {lookup.isPending ? 'Đang tìm…' : 'Kiểm tra số'}
          </button>
        </div>

        <div aria-live='polite'>
          {lookup.isError && (
            <p className='mt-4 rounded-xl bg-red-50 p-4 text-base font-medium text-red-800 dark:bg-red-950 dark:text-red-200'>
              {lookup.error instanceof Error
                ? lookup.error.message
                : 'Chưa tra được số này. Vui lòng thử lại.'}
            </p>
          )}

          {guests?.length === 0 && (
            <div className='mt-4 rounded-xl bg-red-50 p-4 text-red-900 dark:bg-red-950 dark:text-red-100'>
              <p className='flex items-center gap-2 text-lg font-bold'>
                <UserX className='h-6 w-6 shrink-0' aria-hidden='true' />
                Không có khách nào dùng số này
              </p>
              <p className='mt-1 text-base'>
                Kiểm tra lại từng số trên thiệp. Nếu vẫn không có, tìm khách
                bằng họ tên hoặc mã ACTA.
              </p>
              <button
                type='button'
                onClick={onOpenLookup}
                className='mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-xl sm:w-auto border border-red-300 bg-white px-4 text-base font-semibold text-red-900 hover:bg-red-100'
              >
                Tìm theo tên hoặc mã
              </button>
            </div>
          )}

          {guests && guests.length > 1 && (
            <div className='mt-5'>
              <p className='text-lg font-bold text-foreground'>
                Số này có {guests.length} ghế. Chọn đúng khách theo ảnh:
              </p>
              <div className='mt-3 grid gap-3 sm:grid-cols-2'>
                {guests.map((guest) => (
                  <button
                    key={guest.seatId}
                    type='button'
                    onClick={() =>
                      onSelectGuest(guest, lookup.variables ?? phone)
                    }
                    className={`flex items-center gap-4 rounded-xl border-2 p-3 text-left transition ${
                      guest.checkedIn
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950'
                        : 'border-border hover:border-emerald-600'
                    }`}
                  >
                    <GalaGuestPhoto
                      guest={guest}
                      className='h-28 w-[84px] rounded-lg text-2xl'
                    />
                    <span className='min-w-0'>
                      <span className='block text-lg font-bold text-foreground'>
                        {guest.fullName}
                      </span>
                      <span className='block text-base text-muted-foreground'>
                        {formatGalaSeat(guest)}
                      </span>
                      {guest.checkedIn && (
                        <span className='block text-base font-semibold text-emerald-700 dark:text-emerald-300'>
                          Đã có mặt
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
