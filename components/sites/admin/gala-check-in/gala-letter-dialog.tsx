'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  FileImage,
  ImagePlus,
  Loader2,
  ScanText,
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
  useAdminGalaFloorplan,
  useCreateGalaGuest,
  useLoadGalaGuest,
  useReadGalaLetter,
  useUpdateGalaGuestInfo,
} from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import {
  prepareLetterImage,
  preparePortrait,
} from '@/lib/khach/prepare-portrait';
import type {
  GalaAdminGuest,
  GalaLetterReading,
} from '@/types/admin/gala-check-in.type';
import { formatGalaSeat, GalaGuestPhoto } from './gala-guest-display';

interface GalaLetterDialogProps {
  /** Có khách: bổ sung thông tin cho khách này. Không có: tạo chỗ cho khách mới. */
  guest?: GalaAdminGuest | null;
  onClose: () => void;
  onSaved?: (guest: GalaAdminGuest) => void;
  /** 'manual': mở sẵn chế độ điền tay, không cần ảnh thư. Mặc định đọc từ thư. */
  mode?: 'letter' | 'manual';
  /** Tạo khách mới vào đúng ghế này (mở từ "Thêm người" ở ghế trống). */
  initialSeat?: { seatId: string; tableNo: number };
}

const INPUT =
  'h-12 w-full rounded-xl border border-input bg-background px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';

const pad2 = (n: number) => String(n).padStart(2, '0');

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/\s+/g, ' ')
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

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * Nhập khách từ ảnh thư mời. AI đọc tên, chức vụ, doanh nghiệp và "khách mời
 * của lãnh đạo …"; admin xem lại, thêm SĐT, ảnh, chọn ghế rồi tạo chỗ. Mở từ
 * một khách đã có chỗ thì chỉ bổ sung "khách mời của" (và chức vụ, doanh nghiệp).
 */
export function GalaLetterDialog({
  guest: initialGuest,
  onClose,
  onSaved,
  mode = 'letter',
  initialSeat,
}: GalaLetterDialogProps) {
  // Đọc từ ảnh thư hoặc điền tay; đổi qua lại ngay trong hộp.
  const [useLetter, setUseLetter] = useState(mode === 'letter');
  // Điền tay: ô phụ gấp lại, chỉ cần họ tên là tạo được chỗ.
  const [showMore, setShowMore] = useState(false);
  const readLetter = useReadGalaLetter();
  const createGuest = useCreateGalaGuest();
  const updateInfo = useUpdateGalaGuestInfo();
  const loadGuest = useLoadGalaGuest();
  const floorplan = useAdminGalaFloorplan();

  const [guest, setGuest] = useState<GalaAdminGuest | null>(
    initialGuest ?? null,
  );
  const isUpdate = Boolean(guest);

  const [letterPreview, setLetterPreview] = useState<string | null>(null);
  const [reading, setReading] = useState<GalaLetterReading | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    jobTitle: guest?.jobTitle ?? '',
    company: guest?.company ?? '',
    invitedBy: guest?.invitedBy ?? '',
    phone: '',
  });
  const [portrait, setPortrait] = useState<File | null>(null);
  const [portraitPreview, setPortraitPreview] = useState<string | null>(null);
  const [tableNo, setTableNo] = useState<number | null>(
    initialSeat?.tableNo ?? null,
  );
  const [seatId, setSeatId] = useState<string>(initialSeat?.seatId ?? '');
  const letterInput = useRef<HTMLInputElement>(null);
  const portraitInput = useRef<HTMLInputElement>(null);

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const tables = floorplan.data?.tables ?? [];
  // Tên người mời và đại diện bàn đã có, để gõ tay chọn lại cho thống nhất.
  const invitedByOptions = useMemo(() => {
    const names = new Set<string>();
    for (const t of tables) {
      if (t.rep?.name) names.add(t.rep.name);
      for (const seat of t.seats) {
        if (seat.invitedBy) names.add(seat.invitedBy);
        if (seat.heldFor) names.add(seat.heldFor);
      }
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'vi'));
  }, [tables]);
  const freeTables = tables.filter((t) => t.seats.some((s) => !s.registered));
  const activeTable =
    tables.find((t) => t.no === tableNo) ?? freeTables[0] ?? null;
  const freeSeats = activeTable?.seats.filter((s) => !s.registered) ?? [];
  const chosenSeatId =
    seatId && freeSeats.some((s) => s.id === seatId)
      ? seatId
      : (freeSeats[0]?.id ?? '');

  // Khách trùng tên đã có chỗ: gợi ý bổ sung cho họ thay vì tạo chỗ mới.
  const sameName = useMemo(() => {
    const name = fold(form.fullName);
    if (isUpdate || name.length < 4) return [];
    return tables
      .flatMap((t) => t.seats)
      .filter((s) => s.registered && fold(s.name) === name);
  }, [form.fullName, isUpdate, tables]);

  const nameMismatch =
    isUpdate &&
    reading?.fullName &&
    guest &&
    fold(reading.fullName) !== fold(guest.fullName);

  const busy =
    readLetter.isPending ||
    createGuest.isPending ||
    updateInfo.isPending ||
    loadGuest.isPending;

  const handleLetter = async (file: File | undefined) => {
    if (!file) return;
    let prepared: File;
    try {
      prepared = await prepareLetterImage(file);
    } catch (err: unknown) {
      toast.error(errorText(err, 'Chưa mở được ảnh thư này.'));
      return;
    }
    setLetterPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(prepared);
    });
    try {
      const { letter } = await readLetter.mutateAsync(prepared);
      setReading(letter);
      setForm((prev) => ({
        ...prev,
        fullName: letter.fullName || prev.fullName,
        // Bổ sung cho khách có sẵn: không ghi đè chức vụ, doanh nghiệp đã có.
        jobTitle:
          isUpdate && prev.jobTitle
            ? prev.jobTitle
            : letter.jobTitle || prev.jobTitle,
        company:
          isUpdate && prev.company
            ? prev.company
            : letter.company || prev.company,
        invitedBy: letter.invitedBy || prev.invitedBy,
      }));
      if (!letter.invitedBy) {
        toast.message(
          'Thư này không ghi "khách mời của lãnh đạo…". Có thể gõ tay.',
        );
      }
    } catch (err: unknown) {
      toast.error(errorText(err, 'Chưa đọc được thư. Vui lòng thử lại.'));
    }
  };

  // Dán ảnh thư (Ctrl+V / Cmd+V) ở bất kỳ đâu trong hộp; chữ dán vào ô nhập vẫn như thường.
  const handleLetterRef = useRef(handleLetter);
  handleLetterRef.current = handleLetter;
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const file = Array.from(event.clipboardData?.files ?? []).find((f) =>
        f.type.startsWith('image/'),
      );
      if (!file) return;
      event.preventDefault();
      setUseLetter(true);
      void handleLetterRef.current(file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);
  const [dragging, setDragging] = useState(false);

  const handlePortrait = async (file: File | undefined) => {
    if (!file) return;
    try {
      const prepared = await preparePortrait(file);
      setPortrait(prepared);
      setPortraitPreview((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(prepared);
      });
    } catch (err: unknown) {
      toast.error(errorText(err, 'Chưa mở được ảnh này.'));
    }
  };

  const switchToGuest = async (id: string) => {
    try {
      const { guest: found } = await loadGuest.mutateAsync(id);
      setGuest(found);
      setForm((prev) => ({
        ...prev,
        jobTitle: found.jobTitle || prev.jobTitle,
        company: found.company || prev.company,
        // Thư vừa đọc ưu tiên; chưa đọc thư thì giữ thông tin khách đang có.
        invitedBy: prev.invitedBy || found.invitedBy,
      }));
    } catch (err: unknown) {
      toast.error(errorText(err, 'Chưa mở được khách này.'));
    }
  };

  const submit = async () => {
    try {
      if (guest) {
        const res = await updateInfo.mutateAsync({
          seatId: guest.seatId,
          guestKey: guest.guestKey,
          invitedBy: form.invitedBy,
          jobTitle: form.jobTitle,
          company: form.company,
        });
        toast.success(`Đã bổ sung thông tin cho ${res.guest.fullName}.`);
        onSaved?.(res.guest);
        onClose();
        return;
      }
      if (!chosenSeatId) {
        toast.error('Không còn ghế trống ở bàn này. Vui lòng chọn bàn khác.');
        return;
      }
      const data = new FormData();
      data.append('seatId', chosenSeatId);
      data.append('fullName', form.fullName);
      data.append('phoneNumber', form.phone);
      data.append('jobTitle', form.jobTitle);
      data.append('company', form.company);
      data.append('invitedBy', form.invitedBy);
      if (portrait) data.append('photo', portrait);
      const res = await createGuest.mutateAsync(data);
      toast.success(
        `Đã tạo chỗ cho ${res.guest.fullName}: ${formatGalaSeat(res.guest)}.`,
      );
      onSaved?.(res.guest);
      onClose();
    } catch (err: unknown) {
      toast.error(errorText(err, 'Chưa lưu được. Vui lòng thử lại.'));
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className='max-h-[94dvh] overflow-y-auto rounded-2xl p-4 sm:max-w-[640px] sm:p-6 max-sm:inset-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0 max-sm:flex max-sm:flex-col'>
        <DialogHeader className='text-left'>
          <DialogTitle className='flex items-center gap-2 text-xl'>
            <span className='inline-flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'>
              <ScanText className='h-5 w-5' aria-hidden='true' />
            </span>
            {isUpdate
              ? useLetter
                ? 'Bổ sung từ thư mời'
                : 'Khách mời của ai'
              : useLetter
                ? 'Nhập khách từ thư mời'
                : 'Thêm khách'}
          </DialogTitle>
          <DialogDescription className='text-sm'>
            {isUpdate
              ? useLetter
                ? 'Tải ảnh thư mời của khách này, AI đọc "khách mời của lãnh đạo…" rồi bạn xem lại trước khi lưu.'
                : 'Gõ tên người đã mời khách này (lãnh đạo giới thiệu); chức vụ, doanh nghiệp sửa luôn được.'
              : useLetter
                ? 'Tải ảnh thư mời, AI đọc họ tên, chức vụ, doanh nghiệp và người mời. Bạn thêm SĐT, ảnh chân dung, chọn ghế rồi tạo chỗ.'
                : 'Điền họ tên, SĐT, người mời; thêm ảnh chân dung nếu có, chọn ghế rồi tạo chỗ.'}
          </DialogDescription>
        </DialogHeader>

        {guest && (
          <div className='flex items-center gap-3 rounded-xl border border-border p-3'>
            <GalaGuestPhoto
              guest={guest}
              className='h-14 w-11 rounded-lg text-base'
            />
            <div className='min-w-0'>
              <p className='truncate text-base font-bold'>{guest.fullName}</p>
              <p className='text-sm text-muted-foreground'>
                {formatGalaSeat(guest)}
              </p>
            </div>
          </div>
        )}

        <form
          className='grid gap-4 max-sm:flex max-sm:flex-1 max-sm:flex-col'
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div
            role='group'
            aria-label='Cách điền'
            className='grid grid-cols-2 gap-1 rounded-xl bg-muted p-1'
          >
            {(
              [
                [true, 'Từ ảnh thư mời'],
                [false, 'Điền tay'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={label}
                type='button'
                aria-pressed={useLetter === value}
                onClick={() => setUseLetter(value)}
                disabled={busy}
                className={`min-h-10 rounded-lg text-sm font-semibold transition ${
                  useLetter === value
                    ? 'bg-background shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Ảnh thư mời */}
          {useLetter && (
            <div className='grid gap-3 sm:grid-cols-[132px_1fr] sm:items-center'>
              <button
                type='button'
                onClick={() => letterInput.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = Array.from(e.dataTransfer.files).find((f) =>
                    f.type.startsWith('image/'),
                  );
                  if (file && !busy) void handleLetter(file);
                }}
                disabled={busy}
                className={`relative flex aspect-[3/5] w-[132px] items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-amber-400 bg-amber-50 text-amber-900 transition hover:bg-amber-100 disabled:opacity-60 max-sm:mx-auto dark:bg-amber-950/40 dark:text-amber-200 ${
                  dragging ? 'ring-4 ring-amber-400/60' : ''
                }`}
                aria-label={
                  letterPreview ? 'Chọn ảnh thư khác' : 'Chọn ảnh thư mời'
                }
              >
                {letterPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={letterPreview}
                    alt='Ảnh thư mời đã chọn'
                    className='absolute inset-0 h-full w-full object-cover object-top'
                  />
                ) : (
                  <span className='grid justify-items-center gap-1.5 px-2 text-center text-sm font-semibold'>
                    <FileImage className='h-7 w-7' aria-hidden='true' />
                    Chọn, kéo thả hoặc dán ảnh thư
                  </span>
                )}
                {readLetter.isPending && (
                  <span className='absolute inset-0 grid place-items-center bg-black/45 text-white'>
                    <Loader2
                      className='h-7 w-7 animate-spin'
                      aria-label='Đang đọc thư'
                    />
                  </span>
                )}
              </button>
              <input
                ref={letterInput}
                type='file'
                accept='image/*'
                className='hidden'
                onChange={(e) => {
                  void handleLetter(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <div className='grid gap-1.5 text-sm'>
                {readLetter.isPending ? (
                  <p className='font-semibold'>
                    Đang đọc thư, chờ khoảng 10–30 giây…
                  </p>
                ) : reading ? (
                  <>
                    <p className='font-semibold text-emerald-700 dark:text-emerald-300'>
                      Đã đọc xong. Kiểm tra lại các ô bên dưới.
                    </p>
                    <p className='text-muted-foreground'>
                      Trên thư: {reading.honorific || 'Ông/Bà'}{' '}
                      <strong className='text-foreground'>
                        {reading.fullName || '(không rõ tên)'}
                      </strong>
                      {reading.invitedBy &&
                        ` · khách mời của ${reading.invitedBy}`}
                    </p>
                  </>
                ) : (
                  <div className='grid gap-1.5 text-muted-foreground'>
                    <p>
                      Copy ảnh thư (từ Zalo, Messenger, ảnh chụp màn hình…) rồi
                      bấm{' '}
                      <kbd className='rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground'>
                        Ctrl + V
                      </kbd>{' '}
                      ngay trong hộp này. Cũng có thể bấm chọn tệp hoặc kéo thả
                      ảnh vào khung.
                    </p>
                    <p>Ảnh chỉ gửi cho AI đọc, không lưu lại.</p>
                  </div>
                )}
                {nameMismatch && (
                  <p className='flex gap-2 rounded-lg bg-amber-100 p-2.5 text-amber-950'>
                    <AlertTriangle
                      className='mt-0.5 h-4 w-4 shrink-0'
                      aria-hidden='true'
                    />
                    Tên trên thư ({reading?.fullName}) khác tên khách này. Kiểm
                    tra đúng thư của khách chưa.
                  </p>
                )}
              </div>
            </div>
          )}

          {!isUpdate && (
            <Field id='letter-name' label='Họ tên khách'>
              <input
                id='letter-name'
                value={form.fullName}
                onChange={(e) => set('fullName')(e.target.value)}
                maxLength={120}
                required
                autoFocus={!useLetter}
                autoComplete='off'
                enterKeyHint='done'
                placeholder='VD: Nguyễn Văn An'
                className={`${INPUT} h-14 text-lg`}
              />
            </Field>
          )}

          {sameName.length > 0 && (
            <div className='grid gap-2 rounded-xl bg-sky-50 p-3 text-sm text-sky-950 dark:bg-sky-950 dark:text-sky-50'>
              <p className='font-semibold'>
                Đã có khách trùng tên đang giữ chỗ. Nếu đúng người, hãy bổ sung
                cho khách đó thay vì tạo chỗ mới:
              </p>
              <div className='flex flex-wrap gap-2'>
                {sameName.map((s) => (
                  <button
                    key={s.id}
                    type='button'
                    disabled={busy}
                    onClick={() => void switchToGuest(s.id)}
                    className='rounded-full border border-sky-700 px-3 py-1.5 font-semibold hover:bg-sky-100 dark:hover:bg-sky-900'
                  >
                    Bàn {pad2(s.tableNo)} · Ghế {s.no}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!isUpdate && (
            <>
              <div className='grid grid-cols-2 gap-4'>
                <Field id='letter-table' label='Bàn'>
                  <select
                    id='letter-table'
                    value={activeTable?.no ?? ''}
                    onChange={(e) => {
                      setTableNo(Number(e.target.value));
                      setSeatId('');
                    }}
                    disabled={busy || freeTables.length === 0}
                    className={INPUT}
                  >
                    {freeTables.length === 0 && (
                      <option value=''>Hết ghế trống</option>
                    )}
                    {freeTables.map((t) => (
                      <option key={t.no} value={t.no}>
                        Bàn {pad2(t.no)} · còn{' '}
                        {t.seats.filter((s) => !s.registered).length} ghế
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id='letter-seat' label='Ghế'>
                  <select
                    id='letter-seat'
                    value={chosenSeatId}
                    onChange={(e) => setSeatId(e.target.value)}
                    disabled={busy || freeSeats.length === 0}
                    className={INPUT}
                  >
                    {freeSeats.map((s) => (
                      <option key={s.id} value={s.id}>
                        Ghế {s.no}
                        {s.heldFor ? ` · giữ cho ${s.heldFor}` : ''}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </>
          )}

          {/* Thêm khách điền tay: ngoài họ tên, mọi ô gấp lại cho gọn. */}
          {!isUpdate && !useLetter && !showMore ? (
            <button
              type='button'
              onClick={() => setShowMore(true)}
              className='flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-dashed border-border px-4 text-left text-sm font-semibold text-muted-foreground hover:bg-muted'
            >
              <span>
                + Thêm thông tin
                <span className='block text-xs font-normal'>
                  Khách mời của, SĐT, chức vụ, doanh nghiệp, ảnh · không bắt
                  buộc
                </span>
              </span>
            </button>
          ) : (
            <>
              <Field
                id='letter-invited-by'
                label='Khách mời của'
                hint='lãnh đạo giới thiệu'
              >
                <input
                  id='letter-invited-by'
                  value={form.invitedBy}
                  onChange={(e) => set('invitedBy')(e.target.value)}
                  maxLength={160}
                  autoComplete='off'
                  placeholder='VD: Vi Mộng Hằng'
                  list='gala-invited-by-options'
                  className={INPUT}
                />
                <datalist id='gala-invited-by-options'>
                  {invitedByOptions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </Field>

              <div className='grid gap-4 sm:grid-cols-2'>
                <Field id='letter-job' label='Chức vụ'>
                  <input
                    id='letter-job'
                    value={form.jobTitle}
                    onChange={(e) => set('jobTitle')(e.target.value)}
                    maxLength={80}
                    autoComplete='off'
                    className={INPUT}
                  />
                </Field>
                <Field id='letter-company' label='Doanh nghiệp'>
                  <input
                    id='letter-company'
                    value={form.company}
                    onChange={(e) => set('company')(e.target.value)}
                    maxLength={160}
                    autoComplete='off'
                    className={INPUT}
                  />
                </Field>
              </div>

              {!isUpdate && (
                <div className='grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end'>
                  <Field
                    id='letter-phone'
                    label='Số điện thoại'
                    hint='không bắt buộc'
                  >
                    <input
                      id='letter-phone'
                      type='tel'
                      inputMode='tel'
                      value={form.phone}
                      onChange={(e) => set('phone')(e.target.value)}
                      maxLength={20}
                      autoComplete='off'
                      placeholder='09xx xxx xxx'
                      className={INPUT}
                    />
                  </Field>
                  <div className='grid gap-1.5'>
                    <span className='text-sm font-semibold'>
                      Ảnh chân dung
                      <span className='font-normal text-muted-foreground'>
                        {' '}
                        · nên có
                      </span>
                    </span>
                    <div className='flex items-center gap-2'>
                      <button
                        type='button'
                        onClick={() => portraitInput.current?.click()}
                        disabled={busy}
                        className='inline-flex h-12 items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold hover:bg-muted'
                      >
                        {portraitPreview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={portraitPreview}
                            alt='Ảnh chân dung đã chọn'
                            className='h-9 w-7 rounded object-cover'
                          />
                        ) : (
                          <ImagePlus className='h-5 w-5' aria-hidden='true' />
                        )}
                        {portrait ? 'Đổi ảnh' : 'Chọn ảnh'}
                      </button>
                      {portrait && (
                        <button
                          type='button'
                          onClick={() => {
                            setPortrait(null);
                            setPortraitPreview(null);
                          }}
                          aria-label='Bỏ ảnh chân dung'
                          className='inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted'
                        >
                          <X className='h-4 w-4' aria-hidden='true' />
                        </button>
                      )}
                    </div>
                    <input
                      ref={portraitInput}
                      type='file'
                      accept='image/*'
                      className='hidden'
                      onChange={(e) => {
                        void handlePortrait(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>
              )}
            </>
          )}

          <div className='sticky bottom-0 z-10 max-sm:mt-auto -mx-4 -mb-4 grid grid-cols-[1fr_auto] gap-2 border-t border-border bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:-mb-6 sm:px-6'>
            <button
              type='submit'
              disabled={busy || (!isUpdate && !chosenSeatId)}
              className='min-h-14 rounded-xl bg-amber-500 px-5 text-lg font-bold text-amber-950 transition hover:bg-amber-400 disabled:opacity-50'
            >
              {createGuest.isPending || updateInfo.isPending
                ? 'Đang lưu…'
                : isUpdate
                  ? 'Lưu thông tin'
                  : 'Tạo chỗ cho khách'}
            </button>
            <button
              type='button'
              onClick={onClose}
              disabled={busy}
              className='min-h-14 rounded-xl border border-border px-5 text-base font-semibold hover:bg-muted disabled:opacity-50'
            >
              Hủy
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
