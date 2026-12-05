'use client';

import { useRef, useState } from 'react';
import { Check, Loader2, Search, X, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  useAssignGalaMember,
  useGalaMemberSearch,
} from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import { useDebouncedSearch } from '@/hooks/use-debounced-search';
import type {
  GalaAdminGuest,
  GalaMemberOption,
  GalaSeatTarget,
} from '@/types/admin/gala-check-in.type';
import { formatGalaSeat, GalaGuestPhoto } from './gala-guest-display';

interface GalaAssignMemberDialogProps {
  target: Pick<GalaSeatTarget, 'seatId' | 'tableNo' | 'seatNo'>;
  onClose: () => void;
  onAssigned: (guest: GalaAdminGuest) => void;
  /** Khách không phải thành viên ACTA: chuyển sang hộp thêm khách ngoài cho ghế này. */
  onOutsideGuest?: () => void;
}

/** Super admin chọn ghế trống, gõ mã VN hoặc tên, chọn người là thông tin tự điền. */
export function GalaAssignMemberDialog({
  target,
  onClose,
  onAssigned,
  onOutsideGuest,
}: GalaAssignMemberDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { searchTerm, debouncedTerm, handleSearch } = useDebouncedSearch('', {
    delay: 350,
  });
  const [chosen, setChosen] = useState<GalaMemberOption | null>(null);
  const search = useGalaMemberSearch(debouncedTerm);
  const assign = useAssignGalaMember();
  const seatText = formatGalaSeat(target);

  const handleAssign = async () => {
    if (!chosen) return;
    try {
      const res = await assign.mutateAsync({
        seatId: target.seatId,
        userId: chosen.userId,
      });
      toast.success(`Đã thêm ${res.guest.fullName} vào ${seatText}.`);
      onAssigned(res.guest);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Chưa thêm được thành viên. Vui lòng thử lại.',
      );
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !assign.isPending) onClose();
      }}
    >
      <DialogContent
        className='flex flex-col gap-0 overflow-hidden p-0 outline-none max-sm:inset-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0 sm:h-[min(680px,90dvh)] sm:max-w-xl sm:p-0'
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <DialogHeader className='shrink-0 flex-row items-center gap-2 border-b border-border py-2 pl-4 pr-2 sm:pl-6'>
          <div className='min-w-0 flex-1'>
            <DialogTitle className='text-xl leading-snug'>
              Thêm thành viên vào ghế
            </DialogTitle>
            <DialogDescription className='text-base font-semibold text-foreground'>
              {seatText}
            </DialogDescription>
          </div>
          <button
            type='button'
            onClick={onClose}
            disabled={assign.isPending}
            aria-label='Đóng'
            className='inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full hover:bg-muted disabled:opacity-50'
          >
            <X className='h-6 w-6' aria-hidden='true' />
          </button>
        </DialogHeader>

        {chosen ? (
          <ChosenMember
            member={chosen}
            seatText={seatText}
            disabled={assign.isPending}
            onChangeMember={() => {
              setChosen(null);
              // Đợi ô nhập hiện lại rồi mới đặt con trỏ.
              requestAnimationFrame(() => inputRef.current?.focus());
            }}
          />
        ) : (
          <div className='flex min-h-0 flex-1 flex-col'>
            <div className='shrink-0 px-4 pb-2 pt-4 sm:px-6'>
              <label
                htmlFor='gala-member-search'
                className='mb-1.5 block text-base font-semibold'
              >
                Mã VN hoặc tên thành viên
              </label>
              <div className='relative'>
                <Search
                  className='pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground'
                  aria-hidden='true'
                />
                <input
                  ref={inputRef}
                  id='gala-member-search'
                  type='search'
                  value={searchTerm}
                  onChange={(e) => handleSearch(e.target.value)}
                  placeholder='VD: VN12345'
                  autoComplete='off'
                  autoCapitalize='characters'
                  spellCheck={false}
                  enterKeyHint='search'
                  maxLength={60}
                  className='h-14 w-full rounded-xl border border-input bg-background pl-11 pr-4 text-lg outline-none focus-visible:ring-2 focus-visible:ring-ring'
                />
              </div>
              {onOutsideGuest && (
                <button
                  type='button'
                  onClick={onOutsideGuest}
                  disabled={assign.isPending}
                  className='mt-3 flex min-h-12 w-full items-center gap-3 rounded-xl border border-dashed border-amber-400 px-3.5 py-2.5 text-left transition hover:bg-amber-50 disabled:opacity-50 dark:hover:bg-amber-950'
                >
                  <UserPlus
                    className='h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300'
                    aria-hidden='true'
                  />
                  <span className='min-w-0 flex-1'>
                    <span className='block text-base font-semibold'>
                      Khách ngoài ACTA
                    </span>
                    <span className='block text-sm text-muted-foreground'>
                      Không có mã VN: điền tay họ tên, SĐT, ảnh, hoặc đọc từ thư
                      mời
                    </span>
                  </span>
                </button>
              )}
            </div>
            <SearchResults
              term={debouncedTerm.trim()}
              typing={searchTerm.trim() !== debouncedTerm.trim()}
              search={search}
              onChoose={setChosen}
            />
          </div>
        )}

        <footer className='flex shrink-0 gap-2.5 border-t border-border bg-background px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 sm:px-6'>
          <button
            type='button'
            onClick={onClose}
            disabled={assign.isPending}
            className='min-h-14 rounded-xl border border-border px-6 text-base font-semibold hover:bg-muted disabled:opacity-50'
          >
            Thôi
          </button>
          <button
            type='button'
            onClick={() => void handleAssign()}
            disabled={!chosen || assign.isPending}
            className='min-h-14 flex-1 rounded-xl bg-emerald-700 px-5 text-lg font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50'
          >
            {assign.isPending ? 'Đang thêm…' : 'Thêm vào ghế'}
          </button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

function SearchResults({
  term,
  typing,
  search,
  onChoose,
}: {
  term: string;
  typing: boolean;
  search: ReturnType<typeof useGalaMemberSearch>;
  onChoose: (member: GalaMemberOption) => void;
}) {
  const members = term.length >= 2 ? (search.data?.members ?? []) : [];
  const isLoading = typing || search.isFetching;

  let message = '';
  if (term.length < 2) {
    message =
      'Gõ mã VN (VD: VN12345, hoặc chỉ phần số) hoặc ít nhất 2 chữ của tên.';
  } else if (search.isError) {
    message =
      search.error instanceof Error
        ? search.error.message
        : 'Chưa tìm được. Vui lòng thử lại.';
  } else if (!isLoading && search.data && members.length === 0) {
    message = `Không tìm thấy thành viên nào khớp “${term}”.`;
  }

  return (
    <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
      <p
        className='flex min-h-7 items-center gap-2 px-4 text-sm text-muted-foreground sm:px-6'
        aria-live='polite'
      >
        {isLoading && term.length >= 2 ? (
          <>
            <Loader2 className='h-4 w-4 animate-spin' aria-hidden='true' />
            Đang tìm…
          </>
        ) : (
          message
        )}
      </p>
      {members.length > 0 && (
        <ul className='divide-y divide-border border-t border-border'>
          {members.map((member) => (
            <li key={member.userId}>
              <MemberRow member={member} onChoose={() => onChoose(member)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MemberRow({
  member,
  onChoose,
}: {
  member: GalaMemberOption;
  onChoose: () => void;
}) {
  const details = [member.company, member.province].filter(Boolean).join(' · ');
  return (
    <button
      type='button'
      onClick={onChoose}
      disabled={Boolean(member.seat)}
      className='flex min-h-[76px] w-full items-center gap-3 px-4 py-2.5 text-left transition enabled:hover:bg-muted enabled:active:bg-muted disabled:cursor-not-allowed sm:px-6'
    >
      <GalaGuestPhoto
        guest={member}
        className='h-[60px] w-12 rounded-lg text-base'
      />
      <span className='min-w-0 flex-1'>
        <span className='block truncate text-base font-bold leading-snug'>
          {member.fullName}
        </span>
        <span className='block text-sm font-semibold tabular-nums text-sky-800 dark:text-sky-300'>
          {member.actaCode}
          {member.phoneTail && (
            <span className='font-normal text-muted-foreground'>
              {' '}
              · SĐT •••{member.phoneTail}
            </span>
          )}
        </span>
        {details && (
          <span className='block truncate text-sm text-muted-foreground'>
            {details}
          </span>
        )}
        {member.seat && (
          <span className='block text-sm font-semibold text-amber-800 dark:text-amber-300'>
            Đã có chỗ: {formatGalaSeat(member.seat)}
          </span>
        )}
      </span>
      {!member.seat && (
        <span className='shrink-0 rounded-full border border-emerald-700 px-3 py-1.5 text-sm font-bold text-emerald-800 dark:text-emerald-300'>
          Chọn
        </span>
      )}
    </button>
  );
}

function ChosenMember({
  member,
  seatText,
  disabled,
  onChangeMember,
}: {
  member: GalaMemberOption;
  seatText: string;
  disabled: boolean;
  onChangeMember: () => void;
}) {
  const rows: Array<[string, string]> = [
    ['Họ tên', member.fullName],
    ['Mã ACTA', member.actaCode],
    ['Doanh nghiệp', member.company || 'Chưa có, để trống'],
    ['Tỉnh/thành', member.province || 'Chưa có, để trống'],
    [
      'Ảnh chân dung',
      member.photoUrl ? 'Ảnh đại diện tài khoản' : 'Chưa có ảnh',
    ],
    ['SĐT, email', 'Lấy từ tài khoản'],
  ];
  return (
    <div className='min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6'>
      <div className='flex items-center gap-4 rounded-xl border-2 border-emerald-600 p-3'>
        <GalaGuestPhoto
          guest={member}
          className='h-24 w-[72px] rounded-lg text-2xl'
        />
        <div className='min-w-0 flex-1'>
          <p className='text-lg font-bold leading-snug'>{member.fullName}</p>
          <p className='text-base font-semibold tabular-nums text-sky-800 dark:text-sky-300'>
            {member.actaCode}
          </p>
          <p className='mt-1 inline-flex items-center gap-1 text-sm font-semibold text-emerald-800 dark:text-emerald-300'>
            <Check className='h-4 w-4' aria-hidden='true' />
            Vào {seatText}
          </p>
        </div>
      </div>

      <div>
        <p className='mb-1.5 text-sm font-semibold text-muted-foreground'>
          Thông tin sẽ tự điền vào ghế, và thiệp mời được cấp luôn:
        </p>
        <dl className='divide-y divide-border rounded-xl border border-border text-base'>
          {rows.map(([label, value]) => (
            <div key={label} className='flex gap-3 px-3 py-2.5'>
              <dt className='w-32 shrink-0 text-muted-foreground'>{label}</dt>
              <dd className='min-w-0 flex-1 break-words font-medium'>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <button
        type='button'
        onClick={onChangeMember}
        disabled={disabled}
        className='min-h-12 w-full rounded-xl border border-border px-5 text-base font-semibold hover:bg-muted disabled:opacity-50'
      >
        Chọn người khác
      </button>
    </div>
  );
}
