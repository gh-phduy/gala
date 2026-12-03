import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { normalizeVietnamesePhone } from '../../common/utils/vietnamese-phone.util';
import { TURNSTILE_BODY_FIELD } from '../../turnstile/turnstile.constants';
import { GALA_STALL_ID_PATTERN } from '../constants/gala-event.constants';

const trimText = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.normalize('NFC').trim() : value;
const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export class ConfirmGalaSeatDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn vị trí ghế ngồi.' })
  @MaxLength(32)
  @Matches(/^T\d{2}-S\d{2}$/i, {
    message: 'Mã ghế không hợp lệ (định dạng T01-S01).',
  })
  seatId!: string;
}

/** Phần chữ của biểu mẫu khách ngoài ACTA; ảnh đi kèm ở trường `photo`. */
export class BookGalaGuestSeatDto extends ConfirmGalaSeatDto {
  // Họ tên hiện công khai trên sơ đồ: chỉ nhận chữ, không nhận số hay đường dẫn.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value.normalize('NFC').replace(/\s+/g, ' ').trim()
      : value,
  )
  @Matches(/^\p{L}[\p{L}\p{M} .'’-]{1,59}$/u, {
    message: 'Vui lòng nhập họ và tên, chỉ dùng chữ cái (tối đa 60 ký tự).',
  })
  fullName!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? (normalizeVietnamesePhone(value) ?? value)
      : value,
  )
  @Matches(/^0[35789]\d{8}$/, {
    message: 'Vui lòng nhập số di động đủ 10 số.',
  })
  phoneNumber!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4096)
  [TURNSTILE_BODY_FIELD]?: string;
}

/** Biểu mẫu đăng ký gian trống; ảnh sản phẩm đi kèm ở trường `images`. */
export class RegisterGalaStallDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn gian hàng.' })
  @MaxLength(32)
  @Matches(GALA_STALL_ID_PATTERN, {
    message: 'Mã gian hàng không hợp lệ (định dạng A01–B20).',
  })
  stallId!: string;

  // Tên doanh nghiệp hiện công khai trên sơ đồ.
  @Transform(trimText)
  @IsString()
  @MinLength(2, { message: 'Vui lòng nhập tên doanh nghiệp.' })
  @MaxLength(160, { message: 'Tên doanh nghiệp tối đa 160 ký tự.' })
  company!: string;

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(120, { message: 'Tên người đại diện tối đa 120 ký tự.' })
  contactName?: string;

  // Ban tổ chức gọi lại theo số này; không hiện trên sơ đồ công khai.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? (normalizeVietnamesePhone(value) ?? value)
      : value,
  )
  @Matches(/^0[35789]\d{8}$/, {
    message: 'Vui lòng nhập số di động đủ 10 số.',
  })
  phoneNumber!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsEmail({}, { message: 'Email chưa đúng.' })
  @MaxLength(160)
  email?: string;

  // Hiện thành link trên sơ đồ: chỉ nhận tên miền hay địa chỉ http(s).
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    const text = typeof value === 'string' ? value.trim() : value;
    if (text === '') return undefined;
    return typeof text === 'string' && !/^https?:\/\//i.test(text)
      ? `https://${text}`
      : text;
  })
  @Matches(/^https?:\/\/[\w-]+(\.[\w-]+)+(\/\S*)?$/i, {
    message: 'Website chưa đúng, ví dụ: acta.vn',
  })
  @MaxLength(200)
  website?: string;

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(500, { message: 'Giới thiệu tối đa 500 ký tự.' })
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4096)
  [TURNSTILE_BODY_FIELD]?: string;
}
