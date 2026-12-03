'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { APIError } from '@/lib/khach/api';
import { ZALO_SUPPORT_URL } from '@/lib/khach/support';
import { prepareProductImage } from '@/lib/khach/prepare-portrait';
import type { RegisterGalaStallPayload } from '@/types/gala-event.type';

/** Khớp GALA_STALL_MAX_IMAGES ở máy chủ. */
const MAX_IMAGES = 8;

type StallFields = Omit<RegisterGalaStallPayload, 'stallId'>;
type FieldErrors = Partial<Record<keyof StallFields | 'agreed', string>>;

const EMPTY: StallFields = {
  company: '',
  contactName: '',
  phoneNumber: '',
  email: '',
  website: '',
  description: '',
  images: [],
};

function normalizePhone(value: string): string {
  return value.replace(/[\s\-().]/g, '').replace(/^(\+84|84(?=\d{9}$))/, '0');
}

function validate(fields: StallFields, agreed: boolean): FieldErrors {
  const errors: FieldErrors = {};
  if (fields.company.trim().length < 2) {
    errors.company = 'Vui lòng nhập tên doanh nghiệp.';
  }
  if (!/^0[35789]\d{8}$/.test(normalizePhone(fields.phoneNumber))) {
    errors.phoneNumber = 'Vui lòng nhập số di động đủ 10 số.';
  }
  if (
    fields.email.trim() &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())
  ) {
    errors.email = 'Email chưa đúng.';
  }
  if (
    fields.website.trim() &&
    !/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(fields.website.trim())
  ) {
    errors.website = 'Website chưa đúng, ví dụ: acta.vn';
  }
  if (fields.images.length === 0) {
    errors.images = 'Vui lòng thêm ít nhất 1 ảnh sản phẩm.';
  }
  if (!agreed) errors.agreed = 'Vui lòng xác nhận thông tin trước khi gửi.';
  return errors;
}

function describeError(error: unknown): { message: string; code?: string } {
  if (error instanceof APIError && error.statusCode && error.statusCode < 500) {
    const body = error.response as { code?: string } | undefined;
    return { message: error.message, code: body?.code };
  }
  // Máy chủ chỉ trả câu lỗi chung cho 5xx; gửi lại không bị giữ trùng gian.
  return {
    message: 'Chưa gửi được thông tin. Vui lòng kiểm tra mạng rồi bấm gửi lại.',
  };
}

interface GalaStallRegistrationFormProps {
  stallCode: string;
  isPending: boolean;
  error: unknown;
  /** Trả về `false` khi đăng ký chưa thành công. */
  onSubmit: (
    payload: Omit<RegisterGalaStallPayload, 'stallId'>,
  ) => Promise<boolean>;
}

/** Doanh nghiệp tự đăng ký gian trống, như biểu mẫu của web Đại hội cũ. */
export function GalaStallRegistrationForm({
  stallCode,
  isPending,
  error,
  onSubmit,
}: GalaStallRegistrationFormProps) {
  const id = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [fields, setFields] = useState<StallFields>(EMPTY);
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isPreparing, setIsPreparing] = useState(false);
  const [previews, setPreviews] = useState<string[]>([]);

  useEffect(() => {
    const urls = fields.images.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [fields.images]);

  const change = <K extends keyof StallFields>(
    key: K,
    value: StallFields[K],
  ) => {
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const handlePickImages = async (list: FileList | null) => {
    const picked = Array.from(list ?? []).slice(
      0,
      MAX_IMAGES - fields.images.length,
    );
    if (picked.length === 0) return;
    setIsPreparing(true);
    try {
      const prepared: File[] = [];
      for (const file of picked) prepared.push(await prepareProductImage(file));
      change('images', [...fields.images, ...prepared]);
    } catch (err: unknown) {
      setErrors((prev) => ({
        ...prev,
        images:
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
    const found = validate(fields, agreed);
    setErrors(found);
    const order = [
      'company',
      'phoneNumber',
      'email',
      'website',
      'images',
      'agreed',
    ] as const;
    const firstInvalid = order.find((key) => found[key]);
    if (firstInvalid) {
      formRef.current
        ?.querySelector<HTMLElement>(`[data-field='${firstInvalid}']`)
        ?.focus();
      return;
    }
    await onSubmit({
      ...fields,
      company: fields.company.trim(),
      contactName: fields.contactName.trim(),
      phoneNumber: normalizePhone(fields.phoneNumber),
      email: fields.email.trim(),
      website: fields.website.trim(),
      description: fields.description.trim(),
    });
  };

  const serverError = error ? describeError(error) : null;
  const textField = (
    key: 'company' | 'contactName' | 'phoneNumber' | 'email' | 'website',
    label: string,
    props: {
      type?: string;
      inputMode?: 'tel' | 'email' | 'url' | 'text';
      autoComplete?: string;
      placeholder: string;
      maxLength: number;
      required?: boolean;
      hint?: string;
    },
  ) => (
    <div className='st-field'>
      <label htmlFor={`${id}-${key}`} className='st-label'>
        {label}
        {props.required && <span className='st-required'> *</span>}
      </label>
      <input
        id={`${id}-${key}`}
        data-field={key}
        type={props.type ?? 'text'}
        inputMode={props.inputMode}
        autoComplete={props.autoComplete}
        maxLength={props.maxLength}
        placeholder={props.placeholder}
        value={fields[key]}
        disabled={isPending}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={`${id}-${key}-note`}
        onChange={(e) => change(key, e.target.value)}
      />
      {(errors[key] || props.hint) && (
        <p
          id={`${id}-${key}-note`}
          className={errors[key] ? 'st-error' : 'st-hint'}
        >
          {errors[key] || props.hint}
        </p>
      )}
    </div>
  );

  return (
    <form
      ref={formRef}
      className='st-form'
      onSubmit={handleSubmit}
      noValidate
      aria-busy={isPending}
    >
      <p className='st-hint'>
        Đăng ký gian trưng bày sản phẩm cho doanh nghiệp của Quý vị tại gian{' '}
        <strong>{stallCode}</strong>. Mục có dấu * là bắt buộc.
      </p>

      {textField('company', 'Tên doanh nghiệp', {
        autoComplete: 'organization',
        placeholder: 'Công ty TNHH …',
        maxLength: 160,
        required: true,
      })}
      {textField('contactName', 'Người đại diện', {
        autoComplete: 'name',
        placeholder: 'Nguyễn Văn An',
        maxLength: 120,
      })}
      {textField('phoneNumber', 'Số điện thoại', {
        type: 'tel',
        inputMode: 'tel',
        autoComplete: 'tel',
        placeholder: '09xx xxx xxx',
        maxLength: 20,
        required: true,
        hint: 'Ban tổ chức gọi số này để xác nhận gian. Số không hiện trên sơ đồ.',
      })}
      {textField('email', 'Email', {
        type: 'email',
        inputMode: 'email',
        autoComplete: 'email',
        placeholder: 'email@congty.vn',
        maxLength: 160,
      })}
      {textField('website', 'Website', {
        inputMode: 'url',
        autoComplete: 'url',
        placeholder: 'acta.vn',
        maxLength: 200,
      })}

      <div className='st-field'>
        <label htmlFor={`${id}-description`} className='st-label'>
          Giới thiệu sản phẩm, doanh nghiệp
        </label>
        <textarea
          id={`${id}-description`}
          rows={4}
          maxLength={500}
          placeholder='Sản phẩm trưng bày tại gian…'
          value={fields.description}
          disabled={isPending}
          onChange={(e) => change('description', e.target.value)}
        />
        <p className='st-hint'>{fields.description.length}/500 ký tự</p>
      </div>

      <div className='st-field'>
        <p className='st-label'>
          Ảnh sản phẩm<span className='st-required'> *</span>
        </p>
        <input
          ref={fileRef}
          type='file'
          accept='image/*'
          multiple
          hidden
          onChange={(e) => {
            void handlePickImages(e.target.files);
            // Cho phép chọn lại đúng tệp vừa chọn.
            e.target.value = '';
          }}
        />
        <div className='st-images'>
          {previews.map((url, idx) => (
            <div key={url} className='st-image-tile'>
              <img src={url} alt={`Ảnh sản phẩm ${idx + 1}`} />
              <button
                type='button'
                aria-label={`Bỏ ảnh ${idx + 1}`}
                disabled={isPending}
                onClick={() =>
                  change(
                    'images',
                    fields.images.filter((_, i) => i !== idx),
                  )
                }
              >
                <X aria-hidden='true' />
              </button>
            </div>
          ))}
          {fields.images.length < MAX_IMAGES && (
            <button
              type='button'
              data-field='images'
              className={`st-image-add${errors.images ? ' is-invalid' : ''}`}
              disabled={isPending || isPreparing}
              onClick={() => fileRef.current?.click()}
              aria-describedby={`${id}-images-note`}
            >
              {isPreparing ? (
                <Loader2 className='is-spinning' aria-hidden='true' />
              ) : (
                <ImagePlus aria-hidden='true' />
              )}
              <span>{isPreparing ? 'Đang xử lý…' : 'Thêm ảnh'}</span>
            </button>
          )}
        </div>
        <p
          id={`${id}-images-note`}
          className={errors.images ? 'st-error' : 'st-hint'}
          aria-live='polite'
        >
          {errors.images ||
            `Từ 1 đến ${MAX_IMAGES} ảnh (${fields.images.length}/${MAX_IMAGES}). Ảnh hiện trên sơ đồ gian hàng.`}
        </p>
      </div>

      <label
        className={`st-agree${errors.agreed ? ' is-invalid' : ''}`}
        htmlFor={`${id}-agreed`}
      >
        <input
          id={`${id}-agreed`}
          data-field='agreed'
          type='checkbox'
          checked={agreed}
          disabled={isPending}
          onChange={(e) => {
            setAgreed(e.target.checked);
            setErrors((prev) => ({ ...prev, agreed: undefined }));
          }}
        />
        <span>
          Tôi xác nhận thông tin trên là chính xác và hiểu rằng{' '}
          <strong>gian đã đăng ký không tự thay đổi được</strong>.
        </span>
      </label>
      {errors.agreed && <p className='st-error'>{errors.agreed}</p>}


      {serverError && (
        <div className='st-alert' role='alert'>
          <p>{serverError.message}</p>
          {serverError.code === 'GALA_ALREADY_HAS_STALL' && (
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

      <button
        type='submit'
        className='dh-btn dh-btn-gold dh-btn-lg'
        disabled={isPending || isPreparing}
      >
        {isPending ? 'Đang gửi đăng ký…' : 'Xác nhận đăng ký gian'}
      </button>
    </form>
  );
}
