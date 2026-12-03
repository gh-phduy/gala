'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Camera, Loader2 } from 'lucide-react';
import { APIError } from '@/lib/khach/api';
import { ZALO_SUPPORT_URL } from '@/lib/khach/support';
import { preparePortrait } from '@/lib/khach/prepare-portrait';


export interface GalaGuestDraft {
  fullName: string;
  phoneNumber: string;
  photo: File | null;
}

export const EMPTY_GUEST_DRAFT: GalaGuestDraft = {
  fullName: '',
  phoneNumber: '',
  photo: null,
};

interface GalaGuestBookingFormProps {
  draft: GalaGuestDraft;
  loginHref: string;
  /** Super admin tắt thư mời thì chỉ giữ chỗ, không nhắc tới thiệp. */
  withInvitation?: boolean;
  isPending: boolean;
  error: unknown;
  onDraftChange: (change: Partial<GalaGuestDraft>) => void;
  /** Trả về `false` khi giữ chỗ chưa thành công. */
  onSubmit: () => Promise<boolean>;
}

type DraftErrors = Partial<Record<keyof GalaGuestDraft, string>>;

// Dựng bằng RegExp vì tsconfig của repo khai `target: es5`, không nhận cờ `u`
// viết trực tiếp; trình duyệt chạy bản build vẫn hỗ trợ cờ này.
const GUEST_NAME_PATTERN = new RegExp("^\\p{L}[\\p{L}\\p{M} .'’-]{1,59}$", 'u');

function validateDraft(draft: GalaGuestDraft): DraftErrors {
  const errors: DraftErrors = {};
  const name = draft.fullName.normalize('NFC').replace(/\s+/g, ' ').trim();
  const phone = draft.phoneNumber
    .replace(/[\s\-().]/g, '')
    .replace(/^(\+84|84(?=\d{9}$))/, '0');
  if (!draft.photo) errors.photo = 'Vui lòng thêm ảnh chân dung.';
  if (!GUEST_NAME_PATTERN.test(name)) {
    errors.fullName = 'Vui lòng nhập họ và tên, chỉ dùng chữ cái.';
  }
  if (!/^0[35789]\d{8}$/.test(phone)) {
    errors.phoneNumber = 'Vui lòng nhập số di động đủ 10 số.';
  }
  return errors;
}

function describeError(error: unknown): { message: string; code?: string } {
  if (error instanceof APIError && error.statusCode) {
    // Máy chủ chỉ trả câu lỗi chung cho 5xx; gửi lại không bị giữ trùng chỗ.
    if (error.statusCode < 500) {
      const body = error.response as { code?: string } | undefined;
      return { message: error.message, code: body?.code };
    }
  }
  return {
    message: 'Chưa gửi được thông tin. Vui lòng kiểm tra mạng rồi bấm gửi lại.',
  };
}

/** Biểu mẫu giữ chỗ cho khách chưa có tài khoản ACTA. */
export function GalaGuestBookingForm({
  draft,
  loginHref,
  withInvitation = true,
  isPending,
  error,
  onDraftChange,
  onSubmit,
}: GalaGuestBookingFormProps) {
  const id = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [isPreparing, setIsPreparing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!draft.photo) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(draft.photo);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [draft.photo]);

  const change = (field: keyof GalaGuestDraft, value: string | File) => {
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    onDraftChange({ [field]: value });
  };

  const handlePickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setIsPreparing(true);
    try {
      change('photo', await preparePortrait(file));
    } catch (err: unknown) {
      setErrors((prev) => ({
        ...prev,
        photo:
          err instanceof Error
            ? err.message
            : 'Chưa đọc được ảnh này. Vui lòng chọn ảnh khác.',
      }));
    } finally {
      setIsPreparing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isPending || isPreparing) return;
    const found = validateDraft(draft);
    setErrors(found);
    const firstInvalid = (['photo', 'fullName', 'phoneNumber'] as const).find(
      (field) => found[field],
    );
    if (firstInvalid) {
      formRef.current
        ?.querySelector<HTMLElement>(`[data-field='${firstInvalid}']`)
        ?.focus();
      return;
    }
    await onSubmit();
  };

  const serverError = error ? describeError(error) : null;

  return (
    <form
      ref={formRef}
      className='st-form'
      onSubmit={handleSubmit}
      noValidate
      aria-busy={isPending}
    >
      <div className='st-photo'>
        <input
          ref={fileRef}
          type='file'
          accept='image/*'
          hidden
          onChange={(e) => {
            void handlePickPhoto(e.target.files?.[0]);
            // Cho phép chọn lại đúng tệp vừa chọn.
            e.target.value = '';
          }}
        />
        <button
          type='button'
          data-field='photo'
          className={`st-photo-btn${errors.photo ? ' is-invalid' : ''}`}
          disabled={isPending || isPreparing}
          onClick={() => fileRef.current?.click()}
          aria-label={draft.photo ? 'Đổi ảnh chân dung' : 'Thêm ảnh chân dung'}
          aria-describedby={`${id}-photo`}
        >
          {isPreparing ? (
            <Loader2 className='is-spinning' aria-hidden='true' />
          ) : previewUrl ? (
            <img src={previewUrl} alt='' />
          ) : (
            <Camera aria-hidden='true' />
          )}
        </button>
        <div>
          <p className='st-label'>Ảnh chân dung</p>
          <p id={`${id}-photo`} className='st-hint' aria-live='polite'>
            {errors.photo ? (
              <span className='st-error'>{errors.photo}</span>
            ) : draft.photo ? (
              'Chạm vào ảnh nếu muốn đổi.'
            ) : (
              'Ảnh rõ mặt, nhìn thẳng. Nhân viên so ảnh này khi đón Quý vị.'
            )}
          </p>
        </div>
      </div>

      <div className='st-field'>
        <label htmlFor={`${id}-name`} className='st-label'>
          Họ và tên
        </label>
        <input
          id={`${id}-name`}
          data-field='fullName'
          type='text'
          autoComplete='name'
          autoCapitalize='words'
          maxLength={60}
          placeholder='Nguyễn Văn An'
          value={draft.fullName}
          disabled={isPending}
          aria-invalid={Boolean(errors.fullName)}
          aria-describedby={errors.fullName ? `${id}-name-error` : undefined}
          onChange={(e) => change('fullName', e.target.value)}
        />
        {errors.fullName && (
          <p id={`${id}-name-error`} className='st-error'>
            {errors.fullName}
          </p>
        )}
      </div>

      <div className='st-field'>
        <label htmlFor={`${id}-phone`} className='st-label'>
          Số điện thoại
        </label>
        <input
          id={`${id}-phone`}
          data-field='phoneNumber'
          type='tel'
          inputMode='tel'
          autoComplete='tel'
          maxLength={20}
          placeholder='09xx xxx xxx'
          value={draft.phoneNumber}
          disabled={isPending}
          aria-invalid={Boolean(errors.phoneNumber)}
          aria-describedby={`${id}-phone-note`}
          onChange={(e) => change('phoneNumber', e.target.value)}
        />
        <p
          id={`${id}-phone-note`}
          className={errors.phoneNumber ? 'st-error' : 'st-hint'}
        >
          {errors.phoneNumber ||
            (withInvitation
              ? 'Số này in trên thiệp để soát vé. Mỗi số giữ một chỗ.'
              : 'Ban tổ chức dùng số này để đón Quý vị. Mỗi số giữ một chỗ.')}
        </p>
      </div>


      {serverError && (
        <div className='st-alert' role='alert'>
          <p>{serverError.message}</p>
          {serverError.code === 'GALA_PHONE_HAS_ACCOUNT' && (
            <Link href={loginHref} className='dh-btn dh-btn-navy'>
              Đăng nhập ACTA
            </Link>
          )}
          {serverError.code === 'GALA_PHONE_ALREADY_BOOKED' && (
            <a
              href={ZALO_SUPPORT_URL}
              target='_blank'
              rel='noopener noreferrer'
              className='dh-btn dh-btn-navy'
            >
              Nhắn Ban tổ chức qua Zalo
            </a>
          )}
        </div>
      )}

      <p className='st-hint'>
        Họ tên và ảnh sẽ hiện công khai trên sơ đồ bàn; số điện thoại thì không.
        Bấm giữ chỗ là Quý vị đồng ý với việc này. Chỗ đã giữ không tự đổi được.
      </p>

      <button
        type='submit'
        className='dh-btn dh-btn-gold dh-btn-lg'
        disabled={isPending || isPreparing}
      >
        {withInvitation
          ? isPending
            ? 'Đang giữ chỗ và tạo thiệp…'
            : 'Giữ chỗ và nhận thiệp'
          : isPending
            ? 'Đang giữ chỗ…'
            : 'Giữ chỗ'}
      </button>
    </form>
  );
}
