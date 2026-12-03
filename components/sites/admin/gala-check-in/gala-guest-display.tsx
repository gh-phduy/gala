import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { GalaAdminGuest } from '@/types/admin/gala-check-in.type';

export function formatGalaSeat(
  guest: Pick<GalaAdminGuest, 'tableNo' | 'seatNo'>,
): string {
  return `Bàn ${String(guest.tableNo).padStart(2, '0')} · Ghế ${guest.seatNo}`;
}

export function formatGalaTime(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Che bớt số để người soát vé phải nhập theo thiệp, không chép từ màn hình. */
export function maskGalaPhone(phone: string): string {
  return phone ? `••••••• ${phone.slice(-3)}` : '';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return (parts[0] ?? 'A').slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Ảnh tải từ máy chủ ngoài nên có thể chậm hoặc lỗi: luôn có chữ cái đầu. */
export function GalaGuestPhoto({
  guest,
  className,
}: {
  guest: Pick<GalaAdminGuest, 'fullName' | 'photoUrl'>;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState('');
  return (
    <span
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden bg-amber-100 font-bold text-amber-900',
        className,
      )}
    >
      {getInitials(guest.fullName)}
      {guest.photoUrl && failedUrl !== guest.photoUrl && (
        <img
          key={guest.photoUrl}
          src={guest.photoUrl}
          alt={`Ảnh chân dung ${guest.fullName}`}
          loading='lazy'
          decoding='async'
          className='absolute inset-0 h-full w-full object-cover object-top'
          onError={() => setFailedUrl(guest.photoUrl)}
        />
      )}
    </span>
  );
}
