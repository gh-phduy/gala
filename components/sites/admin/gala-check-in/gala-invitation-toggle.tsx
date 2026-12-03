'use client';

import { Mail, MailX } from 'lucide-react';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import {
  useAdminGalaFloorplan,
  useSetGalaInvitationEnabled,
} from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';

/**
 * Super admin bật/tắt thư mời trên web Đại hội. Tắt thì khách chọn ghế xong chỉ
 * được báo đã giữ chỗ; vé vẫn có nên soát vé bằng SĐT vẫn như cũ.
 */
export function GalaInvitationToggle() {
  const { data } = useAdminGalaFloorplan();
  const setEnabled = useSetGalaInvitationEnabled();
  const enabled = data?.event?.invitationEnabled;
  const isKnown = typeof enabled === 'boolean';

  const handleChange = async (next: boolean) => {
    try {
      await setEnabled.mutateAsync(next);
      toast.success(
        next
          ? 'Đã bật thư mời. Khách chọn ghế xong sẽ mở được thư.'
          : 'Đã tắt thư mời. Khách chọn ghế xong chỉ được báo đã giữ chỗ.',
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Chưa đổi được. Vui lòng thử lại.',
      );
    }
  };

  const Icon = enabled === false ? MailX : Mail;
  return (
    <label
      htmlFor='gala-invitation-toggle'
      className='flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-4 py-2.5 sm:w-auto'
    >
      <Icon
        className={`h-5 w-5 shrink-0 ${enabled === false ? 'text-muted-foreground' : 'text-emerald-700 dark:text-emerald-300'}`}
        aria-hidden='true'
      />
      <span className='min-w-0 flex-1'>
        <span className='block text-base font-semibold leading-snug'>
          Thư mời trên web Đại hội
        </span>
        <span className='block text-sm text-muted-foreground'>
          {!isKnown
            ? 'Đang tải…'
            : enabled
              ? 'Đang bật: chọn ghế xong mở được thư mời'
              : 'Đang tắt: chọn ghế xong chỉ báo đã giữ chỗ'}
        </span>
      </span>
      <Switch
        id='gala-invitation-toggle'
        checked={enabled === true}
        disabled={!isKnown || setEnabled.isPending}
        onCheckedChange={(next) => void handleChange(next)}
        className='data-[state=checked]:bg-emerald-700'
      />
    </label>
  );
}
