'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ImagePlus, Loader2, Store, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAdminRegisterGalaStall } from '@/hooks/queries/admin/gala-check-in/gala-check-in-queries';
import { prepareProductImage } from '@/lib/khach/prepare-portrait';
import { galaStallPlaceLabel } from '@/lib/gala-venue';
import type { GalaAdminStall } from '@/types/admin/gala-check-in.type';

const MAX_IMAGES = 8;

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

/** Super admin thêm doanh nghiệp vào một gian trống. Ảnh sản phẩm bổ sung sau cũng được. */
export function GalaStallRegisterDialog({
  stall,
  onClose,
}: {
  stall: GalaAdminStall;
  onClose: () => void;
}) {
  const register = useAdminRegisterGalaStall();
  const [form, setForm] = useState({
    company: '',
    contactName: '',
    phoneNumber: '',
    email: '',
    website: '',
    description: '',
  });
  const [images, setImages] = useState<Array<{ file: File; url: string }>>([]);
  const [preparing, setPreparing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = register.isPending || preparing;

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  // Thu hồi ảnh xem trước khi đóng hộp.
  const imagesRef = useRef(images);
  imagesRef.current = images;
  useEffect(
    () => () =>
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.url)),
    [],
  );

  const addImages = async (files: File[]) => {
    const room = MAX_IMAGES - images.length;
    if (room <= 0) {
      toast.error(`Tối đa ${MAX_IMAGES} ảnh sản phẩm.`);
      return;
    }
    setPreparing(true);
    try {
      const prepared: Array<{ file: File; url: string }> = [];
      for (const file of files.slice(0, room)) {
        const jpeg = await prepareProductImage(file);
        prepared.push({ file: jpeg, url: URL.createObjectURL(jpeg) });
      }
      setImages((prev) => [...prev, ...prepared]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Chưa mở được ảnh.');
    } finally {
      setPreparing(false);
    }
  };

  // Dán ảnh (Ctrl+V) ở bất kỳ đâu trong hộp.
  const addImagesRef = useRef(addImages);
  addImagesRef.current = addImages;
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith('image/'),
      );
      if (files.length === 0) return;
      event.preventDefault();
      void addImagesRef.current(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const submit = async () => {
    const data = new FormData();
    data.append('stallId', stall.stallId);
    for (const [key, value] of Object.entries(form)) data.append(key, value);
    for (const { file } of images) data.append('images', file);
    try {
      const res = await register.mutateAsync(data);
      toast.success(`Đã thêm ${form.company} vào gian ${res.code}.`);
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
      <DialogContent className='max-h-[94dvh] overflow-y-auto rounded-2xl sm:max-w-[560px]'>
        <DialogHeader className='text-left'>
          <DialogTitle className='flex items-center gap-2 text-xl'>
            <span className='inline-flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'>
              <Store className='h-5 w-5' aria-hidden='true' />
            </span>
            Thêm doanh nghiệp vào gian {stall.code}
          </DialogTitle>
          <DialogDescription className='text-sm'>
            {galaStallPlaceLabel(stall)}. Tên doanh nghiệp, người đại diện,
            website, giới thiệu và ảnh hiện trên sơ đồ khách xem; SĐT và email
            chỉ Ban tổ chức thấy.
          </DialogDescription>
        </DialogHeader>

        <form
          className='grid gap-4'
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field id='stall-company' label='Tên doanh nghiệp'>
            <input
              id='stall-company'
              value={form.company}
              onChange={(e) => set('company')(e.target.value)}
              required
              minLength={2}
              maxLength={160}
              autoComplete='off'
              className={INPUT}
            />
          </Field>

          <div className='grid gap-4 sm:grid-cols-2'>
            <Field id='stall-contact' label='Người đại diện'>
              <input
                id='stall-contact'
                value={form.contactName}
                onChange={(e) => set('contactName')(e.target.value)}
                maxLength={120}
                autoComplete='off'
                className={INPUT}
              />
            </Field>
            <Field id='stall-phone' label='Số điện thoại' hint='chỉ BTC thấy'>
              <input
                id='stall-phone'
                type='tel'
                inputMode='tel'
                value={form.phoneNumber}
                onChange={(e) => set('phoneNumber')(e.target.value)}
                required
                maxLength={20}
                autoComplete='off'
                placeholder='09xx xxx xxx'
                className={INPUT}
              />
            </Field>
          </div>

          <div className='grid gap-4 sm:grid-cols-2'>
            <Field id='stall-email' label='Email' hint='không bắt buộc'>
              <input
                id='stall-email'
                type='email'
                value={form.email}
                onChange={(e) => set('email')(e.target.value)}
                maxLength={160}
                autoComplete='off'
                className={INPUT}
              />
            </Field>
            <Field id='stall-website' label='Website' hint='không bắt buộc'>
              <input
                id='stall-website'
                value={form.website}
                onChange={(e) => set('website')(e.target.value)}
                maxLength={200}
                autoComplete='off'
                placeholder='VD: acta.vn'
                className={INPUT}
              />
            </Field>
          </div>

          <Field id='stall-desc' label='Giới thiệu' hint='không bắt buộc'>
            <textarea
              id='stall-desc'
              value={form.description}
              onChange={(e) => set('description')(e.target.value)}
              maxLength={500}
              rows={3}
              className={`${INPUT} h-auto min-h-[88px] py-3`}
            />
          </Field>

          <div className='grid gap-2'>
            <p className='text-sm font-semibold'>
              Ảnh sản phẩm
              <span className='font-normal text-muted-foreground'>
                {' '}
                · tối đa {MAX_IMAGES}, có thể bổ sung sau · dán bằng Ctrl + V
              </span>
            </p>
            <div className='flex flex-wrap gap-2'>
              {images.map((img, idx) => (
                <span key={img.url} className='relative'>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.url}
                    alt={`Ảnh sản phẩm ${idx + 1}`}
                    className='h-20 w-20 rounded-lg object-cover'
                  />
                  <button
                    type='button'
                    onClick={() => {
                      URL.revokeObjectURL(img.url);
                      setImages((prev) => prev.filter((_, i) => i !== idx));
                    }}
                    aria-label={`Bỏ ảnh ${idx + 1}`}
                    className='absolute -right-2 -top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-background shadow ring-1 ring-border'
                  >
                    <X className='h-4 w-4' aria-hidden='true' />
                  </button>
                </span>
              ))}
              {images.length < MAX_IMAGES && (
                <button
                  type='button'
                  onClick={() => fileInput.current?.click()}
                  disabled={busy}
                  className='inline-flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-amber-400 text-xs font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-60 dark:text-amber-200 dark:hover:bg-amber-950'
                >
                  {preparing ? (
                    <Loader2
                      className='h-5 w-5 animate-spin'
                      aria-hidden='true'
                    />
                  ) : (
                    <ImagePlus className='h-5 w-5' aria-hidden='true' />
                  )}
                  Thêm ảnh
                </button>
              )}
            </div>
            <input
              ref={fileInput}
              type='file'
              accept='image/*'
              multiple
              className='hidden'
              onChange={(e) => {
                void addImages(Array.from(e.target.files ?? []));
                e.target.value = '';
              }}
            />
          </div>

          <div className='grid gap-2 pt-1 sm:grid-cols-[1fr_auto]'>
            <button
              type='submit'
              disabled={busy}
              className='min-h-12 rounded-xl bg-amber-500 px-5 text-base font-bold text-amber-950 transition hover:bg-amber-400 disabled:opacity-50'
            >
              {register.isPending ? 'Đang lưu…' : `Thêm vào gian ${stall.code}`}
            </button>
            <button
              type='button'
              onClick={onClose}
              disabled={busy}
              className='min-h-12 rounded-xl border border-border px-5 text-base font-semibold hover:bg-muted disabled:opacity-50'
            >
              Hủy
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
