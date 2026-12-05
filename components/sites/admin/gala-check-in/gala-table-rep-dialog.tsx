'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Crown, Loader2, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  useGalaMemberSearch,
  useLoadGalaGuest,
  useSaveGalaTableRep,
} from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import { useDebouncedSearch } from '@/hooks/use-debounced-search';
import type {
  GalaAdminTableRep,
  GalaPublicLayoutSeat,
  GalaPublicLayoutTable,
} from '@/types/admin/gala-check-in.type';
import { GalaGuestPhoto } from './gala-guest-display';

interface GalaTableRepDialogProps {
  table: GalaPublicLayoutTable;
  /** Cả sơ đồ, để tìm khách ở mọi bàn. */
  tables: GalaPublicLayoutTable[];
  /** Bản đầy đủ của bàn này (có SĐT, ghi chú); chưa có đại diện thì null. */
  rep: GalaAdminTableRep | null;
  /** Đại diện mọi bàn, để báo người đang chọn còn đại diện bàn nào. */
  allReps: GalaAdminTableRep[];
  onClose: () => void;
}

/** Người được chọn: một khách đang có ghế, hoặc một thành viên ACTA. */
type Person =
  | { kind: 'seat'; seatId: string; userId?: string; actaCode: string }
  | { kind: 'member'; userId: string; actaCode: string };

const INPUT =
  'h-12 w-full rounded-xl border border-input bg-background px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring';

const pad2 = (n: number) => String(n).padStart(2, '0');

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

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

function sameCode(a?: string | null, b?: string | null): boolean {
  return Boolean(a && b && a.toUpperCase() === b.toUpperCase());
}

/** Một dòng kết quả tìm kiếm. */
function ResultRow({
  name,
  photoUrl,
  detail,
  badge,
  active,
  disabled,
  onPick,
}: {
  name: string;
  photoUrl: string;
  detail: string;
  badge?: string;
  active: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  return (
    <li>
      <button
        type='button'
        aria-pressed={active}
        disabled={disabled}
        onClick={onPick}
        className={`flex min-h-14 w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition ${
          active
            ? 'bg-violet-50 ring-1 ring-violet-600 dark:bg-violet-950'
            : 'hover:bg-muted'
        }`}
      >
        <GalaGuestPhoto
          guest={{ fullName: name, photoUrl }}
          className='h-10 w-10 rounded-full text-sm'
        />
        <span className='min-w-0 flex-1'>
          <span className='block truncate font-semibold'>{name}</span>
          <span className='block truncate text-sm text-muted-foreground'>
            {detail}
          </span>
        </span>
        {badge && (
          <span className='shrink-0 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-800 dark:bg-violet-900 dark:text-violet-100'>
            {badge}
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * Super admin chọn đại diện bàn: tìm theo mã VN hoặc tên (khách đã đặt chỗ ở
 * mọi bàn và thành viên ACTA), chọn nhanh khách tại bàn, hoặc gõ tay.
 * Một người có thể đại diện nhiều bàn.
 */
export function GalaTableRepDialog({
  table,
  tables,
  rep,
  allReps,
  onClose,
}: GalaTableRepDialogProps) {
  const saveRep = useSaveGalaTableRep();
  const loadGuest = useLoadGalaGuest();
  const tableLabel = `Bàn ${pad2(table.no)}`;
  const tableGuests = table.seats.filter((seat) => seat.registered);

  const { searchTerm, debouncedTerm, handleSearch } = useDebouncedSearch('', {
    delay: 300,
  });
  const term = debouncedTerm.trim();
  const memberSearch = useGalaMemberSearch(term);

  const [form, setForm] = useState({
    name: rep?.name ?? '',
    jobTitle: rep?.jobTitle ?? '',
    company: rep?.company ?? '',
    phone: rep?.phone ?? '',
    note: rep?.note ?? '',
    label: rep?.label ?? '',
  });
  const [person, setPerson] = useState<Person | null>(() => {
    if (!rep) return null;
    if (rep.seatId) {
      return {
        kind: 'seat',
        seatId: rep.seatId,
        userId: rep.userId ?? undefined,
        actaCode: rep.actaCode,
      };
    }
    if (rep.userId) {
      return { kind: 'member', userId: rep.userId, actaCode: rep.actaCode };
    }
    return null;
  });
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const busy = saveRep.isPending;

  // Ghế giữ cho người đại diện: bắt đầu từ các ghế trống đang giữ của bàn.
  const freeSeatIds = table.seats
    .filter((seat) => !seat.registered)
    .map((seat) => seat.id);
  const [heldIds, setHeldIds] = useState<Set<string>>(
    () =>
      new Set(
        table.seats
          .filter((seat) => !seat.registered && seat.heldFor)
          .map((seat) => seat.id),
      ),
  );

  // Khách đã đặt chỗ ở mọi bàn, khớp mã VN hoặc tên.
  const allGuests = useMemo(
    () => tables.flatMap((t) => t.seats.filter((seat) => seat.registered)),
    [tables],
  );
  const guestResults = useMemo(() => {
    if (term.length < 2) return [];
    const q = fold(term);
    return allGuests
      .filter(
        (seat) =>
          fold(seat.actaCode).includes(q) || fold(seat.name).includes(q),
      )
      .slice(0, 8);
  }, [allGuests, term]);
  const memberResults = (memberSearch.data?.members ?? [])
    .filter(
      (member) =>
        !guestResults.some((seat) => sameCode(seat.actaCode, member.actaCode)),
    )
    .slice(0, 8);

  /** Các bàn khác mà một người đang đại diện. */
  const otherTablesOf = (userId?: string | null, actaCode?: string | null) =>
    allReps
      .filter(
        (item) =>
          item.tableNo !== table.no &&
          ((userId && item.userId === userId) ||
            sameCode(item.actaCode, actaCode)),
      )
      .map((item) => item.tableNo);

  const repBadge = (userId?: string | null, actaCode?: string | null) => {
    const others = otherTablesOf(userId, actaCode);
    return others.length ? `Đang đại diện ${others.length} bàn` : undefined;
  };

  const isActive = (p: Person) =>
    Boolean(
      person &&
      ((p.kind === 'seat' &&
        person.kind === 'seat' &&
        p.seatId === person.seatId) ||
        (p.kind === 'member' &&
          person.kind === 'member' &&
          p.userId === person.userId)),
    );

  const pickSeat = async (seat: GalaPublicLayoutSeat) => {
    setPerson({ kind: 'seat', seatId: seat.id, actaCode: seat.actaCode });
    setForm((prev) => ({
      ...prev,
      name: seat.name,
      jobTitle: seat.jobTitle || prev.jobTitle,
      company: seat.company || prev.company,
      phone: '',
    }));
    // SĐT không có trong sơ đồ: lấy từ hồ sơ khách.
    try {
      const { guest } = await loadGuest.mutateAsync(seat.id);
      setForm((prev) => ({
        ...prev,
        name: guest.fullName || prev.name,
        jobTitle: guest.jobTitle || prev.jobTitle,
        company: guest.company || prev.company,
        phone: guest.phoneNumber || prev.phone,
      }));
    } catch {
      // Vẫn dùng được tên trên sơ đồ; khi lưu máy chủ tự lấy SĐT của ghế.
    }
  };

  const pickMember = (member: {
    userId: string;
    fullName: string;
    actaCode: string;
    company: string;
  }) => {
    setPerson({
      kind: 'member',
      userId: member.userId,
      actaCode: member.actaCode,
    });
    setForm((prev) => ({
      ...prev,
      name: member.fullName,
      company: member.company || prev.company,
      phone: '',
    }));
  };

  const selectedOthers = person
    ? otherTablesOf(
        person.kind === 'member' ? person.userId : person.userId,
        person.actaCode,
      )
    : [];

  const submit = async (clear = false) => {
    const name = clear ? '' : form.name.trim();
    if (!clear && !name) {
      toast.error('Vui lòng nhập người hoặc đơn vị đại diện.');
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
        label: form.label,
        heldSeatIds: clear ? '' : [...heldIds].join(','),
        ...(!clear && person?.kind === 'seat' ? { seatId: person.seatId } : {}),
        ...(!clear && person?.kind === 'member'
          ? { userId: person.userId }
          : {}),
        ...(!clear && person ? { actaCode: person.actaCode } : {}),
        // Chưa chọn lại ai và giữ nguyên tên: giữ liên kết thành viên cũ.
        ...(!clear && !person && rep && rep.name === name
          ? {
              actaCode: rep.actaCode,
              ...(rep.userId ? { userId: rep.userId } : {}),
            }
          : {}),
      });
      toast.success(
        clear
          ? `Đã xóa đại diện ${tableLabel}.`
          : `Đã lưu đại diện ${tableLabel}: ${name}${
              heldIds.size ? `, giữ ${heldIds.size} ghế` : ''
            }.`,
      );
      onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Chưa lưu được. Vui lòng thử lại.',
      );
    }
  };

  const searching = term.length >= 2;
  const typing = searchTerm.trim() !== term;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className='max-h-[94dvh] overflow-y-auto rounded-2xl p-4 sm:max-w-[560px] sm:p-6 max-sm:inset-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0 max-sm:flex max-sm:flex-col'>
        <DialogHeader className='text-left'>
          <DialogTitle className='flex items-center gap-2 text-xl'>
            <span className='inline-flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200'>
              <Crown className='h-5 w-5' aria-hidden='true' />
            </span>
            Đại diện {tableLabel}
          </DialogTitle>
          <DialogDescription className='text-sm'>
            Một người có thể đại diện nhiều bàn. Họ tên, chức vụ, doanh nghiệp
            hiện trên sơ đồ khách xem; SĐT và ghi chú chỉ Ban tổ chức thấy.
          </DialogDescription>
        </DialogHeader>

        <form
          className='grid gap-4 max-sm:flex max-sm:flex-1 max-sm:flex-col'
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className='grid gap-2'>
            <label htmlFor='rep-search' className='text-sm font-semibold'>
              Tìm người đại diện
              <span className='font-normal text-muted-foreground'>
                {' '}
                · mã VN, tên, hoặc gõ tên đơn vị (VD: Liên Minh ACTA)
              </span>
            </label>
            <div className='relative'>
              <Search
                className='pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground'
                aria-hidden='true'
              />
              <input
                id='rep-search'
                type='search'
                value={searchTerm}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder='VD: VN20567'
                autoComplete='off'
                className={`${INPUT} pl-11`}
              />
              {(typing || memberSearch.isFetching) && searching && (
                <Loader2
                  className='absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground'
                  aria-label='Đang tìm'
                />
              )}
            </div>

            {searching ? (
              <div className='grid max-h-72 gap-3 overflow-y-auto rounded-xl border border-border p-2'>
                {/* Đại diện là đơn vị hay tên không có trong ACTA: dùng nguyên chữ đã gõ. */}
                <button
                  type='button'
                  disabled={busy}
                  onClick={() => {
                    setPerson(null);
                    setForm((prev) => ({
                      ...prev,
                      name: term,
                      jobTitle: '',
                      company: '',
                      phone: '',
                    }));
                    handleSearch('');
                  }}
                  className='flex min-h-12 w-full items-center gap-3 rounded-xl border border-dashed border-violet-500 px-3 py-2 text-left hover:bg-violet-50 disabled:opacity-50 dark:hover:bg-violet-950'
                >
                  <Crown
                    className='h-5 w-5 shrink-0 text-violet-700 dark:text-violet-300'
                    aria-hidden='true'
                  />
                  <span className='min-w-0 flex-1'>
                    <span className='block truncate font-semibold'>
                      Dùng “{term}” làm đại diện
                    </span>
                    <span className='block text-sm text-muted-foreground'>
                      Gõ tay: đơn vị, nhóm hoặc người không có mã VN
                    </span>
                  </span>
                </button>
                {guestResults.length > 0 && (
                  <section>
                    <p className='px-2 pb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground'>
                      Khách đã đặt chỗ
                    </p>
                    <ul className='grid gap-1'>
                      {guestResults.map((seat) => (
                        <ResultRow
                          key={seat.id}
                          name={seat.name}
                          photoUrl={seat.photoUrl}
                          detail={[
                            seat.actaCode,
                            `Bàn ${pad2(seat.tableNo)} · Ghế ${seat.no}`,
                            seat.company,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          badge={repBadge(undefined, seat.actaCode)}
                          active={isActive({
                            kind: 'seat',
                            seatId: seat.id,
                            actaCode: seat.actaCode,
                          })}
                          disabled={busy}
                          onPick={() => void pickSeat(seat)}
                        />
                      ))}
                    </ul>
                  </section>
                )}
                {memberResults.length > 0 && (
                  <section>
                    <p className='px-2 pb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground'>
                      Thành viên ACTA
                    </p>
                    <ul className='grid gap-1'>
                      {memberResults.map((member) => (
                        <ResultRow
                          key={member.userId}
                          name={member.fullName}
                          photoUrl={member.photoUrl}
                          detail={[
                            member.actaCode,
                            member.seat
                              ? `Bàn ${pad2(member.seat.tableNo)} · Ghế ${member.seat.seatNo}`
                              : 'Chưa đặt chỗ',
                            member.company,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          badge={repBadge(member.userId, member.actaCode)}
                          active={isActive({
                            kind: 'member',
                            userId: member.userId,
                            actaCode: member.actaCode,
                          })}
                          disabled={busy}
                          onPick={() => pickMember(member)}
                        />
                      ))}
                    </ul>
                  </section>
                )}
                {!typing &&
                  !memberSearch.isFetching &&
                  guestResults.length === 0 &&
                  memberResults.length === 0 && (
                    <p className='px-2 py-3 text-sm text-muted-foreground'>
                      Không thấy ai trong ACTA khớp “{term}”. Bấm dòng tím ở
                      trên để dùng nguyên chữ này làm đại diện.
                    </p>
                  )}
              </div>
            ) : (
              tableGuests.length > 0 && (
                <div className='grid gap-1.5'>
                  <p className='text-xs text-muted-foreground'>
                    Hoặc chọn nhanh khách tại bàn:
                  </p>
                  <div className='flex flex-wrap gap-2'>
                    {tableGuests.map((seat) => {
                      const active = isActive({
                        kind: 'seat',
                        seatId: seat.id,
                        actaCode: seat.actaCode,
                      });
                      return (
                        <button
                          key={seat.id}
                          type='button'
                          aria-pressed={active}
                          disabled={busy}
                          onClick={() => void pickSeat(seat)}
                          className={`inline-flex max-w-full items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm transition ${
                            active
                              ? 'border-violet-600 bg-violet-50 font-semibold text-violet-900 ring-1 ring-violet-600 dark:bg-violet-950 dark:text-violet-100'
                              : 'border-border hover:bg-muted'
                          }`}
                        >
                          <GalaGuestPhoto
                            guest={{
                              fullName: seat.name,
                              photoUrl: seat.photoUrl,
                            }}
                            className='h-7 w-7 rounded-full text-[11px]'
                          />
                          <span className='truncate'>
                            Ghế {seat.no} · {seat.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </div>

          {person && (
            <div className='flex items-start gap-2 rounded-xl bg-violet-50 px-3 py-2.5 text-sm text-violet-950 dark:bg-violet-950 dark:text-violet-50'>
              <Crown className='mt-0.5 h-4 w-4 shrink-0' aria-hidden='true' />
              <p className='min-w-0 flex-1'>
                Đã chọn <strong>{form.name || 'người này'}</strong>
                {person.actaCode && ` (${person.actaCode})`}.
                {selectedOthers.length > 0 &&
                  ` Người này cũng đang đại diện ${selectedOthers
                    .map((no) => `Bàn ${pad2(no)}`)
                    .join(', ')}.`}
                {loadGuest.isPending && ' Đang lấy SĐT…'}
              </p>
              <button
                type='button'
                onClick={() => setPerson(null)}
                aria-label='Bỏ chọn, gõ tay'
                title='Bỏ chọn, gõ tay'
                className='-m-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-violet-100 dark:hover:bg-violet-900'
              >
                <X className='h-4 w-4' aria-hidden='true' />
              </button>
            </div>
          )}

          <Field id='rep-name' label='Người hoặc đơn vị đại diện'>
            <input
              id='rep-name'
              value={form.name}
              onChange={(e) => set('name')(e.target.value)}
              maxLength={120}
              required
              autoComplete='off'
              placeholder='VD: Nguyễn Văn An, hoặc Liên Minh ACTA'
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
                placeholder={
                  person ? 'Để trống: lấy từ hồ sơ khi lưu' : 'VD: 0901 234 567'
                }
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

          <Field
            id='rep-label'
            label='Ghi chú bàn'
            hint='hiện khi rê chuột vào bàn trên sơ đồ'
          >
            <input
              id='rep-label'
              value={form.label}
              onChange={(e) => set('label')(e.target.value)}
              maxLength={120}
              autoComplete='off'
              placeholder='VD: Tâm Trí Việt'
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

          <fieldset className='grid gap-2 rounded-xl border border-border p-3'>
            <legend className='px-1 text-sm font-semibold'>
              Giữ ghế cho người đại diện
              <span className='font-normal text-muted-foreground'>
                {' '}
                · {heldIds.size} ghế
              </span>
            </legend>
            <p className='text-xs text-muted-foreground'>
              Ghế giữ chưa cần tên khách. Sau này điền khách vào ghế (thêm người
              hoặc nhập từ thư mời), &quot;Khách mời của&quot; tự là người đại
              diện.
            </p>
            <div className='grid grid-cols-5 gap-1.5'>
              {table.seats.map((seat) => {
                const on = heldIds.has(seat.id);
                const label = seat.registered
                  ? `Ghế ${seat.no}: ${seat.name}`
                  : on
                    ? `Ghế ${seat.no}: đang giữ`
                    : `Ghế ${seat.no}: trống`;
                return (
                  <button
                    key={seat.id}
                    type='button'
                    disabled={seat.registered || busy}
                    aria-pressed={on}
                    title={label}
                    aria-label={label}
                    onClick={() =>
                      setHeldIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(seat.id)) next.delete(seat.id);
                        else next.add(seat.id);
                        return next;
                      })
                    }
                    className={`flex h-11 items-center justify-center rounded-lg text-sm font-bold tabular-nums transition ${
                      seat.registered
                        ? 'bg-amber-300 text-amber-950 opacity-60'
                        : on
                          ? 'bg-violet-700 text-white ring-2 ring-violet-300'
                          : 'border border-dashed border-muted-foreground/60 text-muted-foreground hover:border-violet-600'
                    }`}
                  >
                    {seat.no}
                  </button>
                );
              })}
            </div>
            <div className='flex flex-wrap gap-2 text-sm'>
              <button
                type='button'
                disabled={busy || freeSeatIds.length === 0}
                onClick={() => setHeldIds(new Set(freeSeatIds))}
                className='rounded-full border border-violet-600 px-3 py-1.5 font-semibold text-violet-800 hover:bg-violet-50 disabled:opacity-50 dark:text-violet-200 dark:hover:bg-violet-950'
              >
                Giữ tất cả {freeSeatIds.length} ghế trống
              </button>
              {heldIds.size > 0 && (
                <button
                  type='button'
                  disabled={busy}
                  onClick={() => setHeldIds(new Set())}
                  className='rounded-full border border-border px-3 py-1.5 font-semibold hover:bg-muted'
                >
                  Bỏ giữ hết
                </button>
              )}
              <span className='inline-flex items-center gap-1.5 text-xs text-muted-foreground'>
                <span className='h-3 w-3 rounded bg-amber-300' /> có khách
                <span className='ml-2 h-3 w-3 rounded bg-violet-700' /> giữ
              </span>
            </div>
          </fieldset>

          {rep && (
            <p className='text-xs text-muted-foreground'>
              {formatUpdated(rep)}
            </p>
          )}

          <div className='sticky bottom-0 z-10 max-sm:mt-auto -mx-4 -mb-4 grid grid-cols-[1fr_auto] items-center gap-2 border-t border-border bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:-mb-6 sm:px-6'>
            <button
              type='submit'
              disabled={busy}
              className='min-h-14 rounded-xl bg-violet-700 px-5 text-lg font-bold text-white transition hover:bg-violet-800 disabled:opacity-50'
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
