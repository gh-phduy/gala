import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { normalizeVietnamesePhone } from '../../common/utils/vietnamese-phone.util';
import { GALA_STALL_ID_PATTERN } from '../constants/gala-event.constants';

const tidy = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value.normalize('NFC').replace(/ +/g, ' ').trim()
    : value;
const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export class ReleaseGalaStallDto {
  @Matches(GALA_STALL_ID_PATTERN, { message: 'Mã gian hàng không hợp lệ.' })
  stallId!: string;

  /** Doanh nghiệp Super admin đang xem; gian đã đổi doanh nghiệp thì không thao tác. */
  @IsString()
  @MaxLength(160)
  company!: string;
}

/**
 * Super admin chuyển doanh nghiệp sang gian khác. Gian đích trống thì chuyển;
 * gian đích đã có doanh nghiệp thì hoán đổi, khi đó phải gửi `toCompany` để
 * chắc admin đang thấy đúng doanh nghiệp bên đó.
 */
export class ChangeGalaStallDto extends ReleaseGalaStallDto {
  @Matches(GALA_STALL_ID_PATTERN, { message: 'Mã gian đích không hợp lệ.' })
  toStallId!: string;

  /** Có giá trị: hoán đổi với đúng doanh nghiệp này. Bỏ trống: gian đích phải đang trống. */
  @IsOptional()
  @IsString()
  @MaxLength(160)
  toCompany?: string;
}

/**
 * Super admin thêm doanh nghiệp vào gian trống: mọi ô đều không bắt buộc.
 * Có SĐT thì vẫn kiểm đúng số di động và mỗi số chỉ giữ một gian.
 */
export class AdminRegisterGalaStallDto {
  @Matches(GALA_STALL_ID_PATTERN, { message: 'Mã gian hàng không hợp lệ.' })
  stallId!: string;

  @IsOptional()
  @Transform(tidy)
  @IsString()
  @MaxLength(160, { message: 'Tên doanh nghiệp tối đa 160 ký tự.' })
  company?: string;

  @IsOptional()
  @Transform(tidy)
  @IsString()
  @MaxLength(120, { message: 'Tên người đại diện tối đa 120 ký tự.' })
  contactName?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string' || value.trim() === '') return undefined;
    return normalizeVietnamesePhone(value) ?? value;
  })
  @Matches(/^0[35789]\d{8}$/, {
    message: 'Số điện thoại chưa đúng (số di động 10 số), hoặc để trống.',
  })
  phoneNumber?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsEmail({}, { message: 'Email chưa đúng, hoặc để trống.' })
  @MaxLength(160)
  email?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    const text = typeof value === 'string' ? value.trim() : value;
    if (text === '') return undefined;
    return typeof text === 'string' && !/^https?:\/\//i.test(text)
      ? `https://${text}`
      : text;
  })
  @Matches(/^https?:\/\/[\w-]+(\.[\w-]+)+(\/\S*)?$/i, {
    message: 'Website chưa đúng (ví dụ: acta.vn), hoặc để trống.',
  })
  @MaxLength(200)
  website?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.normalize('NFC').trim() : value,
  )
  @IsString()
  @MaxLength(500, { message: 'Giới thiệu tối đa 500 ký tự.' })
  description?: string;
}

/**
 * Super admin sửa thông tin gian đã có doanh nghiệp. Gửi lại đủ các ô (ô trống
 * là xóa ô đó). `currentCompany` là tên đang xem để không ghi đè nhầm gian vừa
 * đổi chủ; `removeImageIds` là mã ảnh cần gỡ, ngăn bằng dấu phẩy.
 */
export class AdminUpdateGalaStallDto extends AdminRegisterGalaStallDto {
  @IsString()
  @MaxLength(160)
  currentCompany!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  removeImageIds?: string;
}
