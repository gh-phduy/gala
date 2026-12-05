import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { normalizeVietnamesePhone } from '../../common/utils/vietnamese-phone.util';
import {
  GALA_GUEST_KEY_PATTERN,
  GALA_SEAT_ID_PATTERN,
} from '../constants/gala-event.constants';

const tidy = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value.normalize('NFC').replace(/\s+/g, ' ').trim()
    : value;

/** Thông tin bổ sung đọc từ thư mời (hoặc admin gõ). */
class GalaGuestExtraDto {
  @IsOptional()
  @Transform(tidy)
  @IsString()
  @MaxLength(80, { message: 'Chức vụ tối đa 80 ký tự.' })
  jobTitle?: string;

  @IsOptional()
  @Transform(tidy)
  @IsString()
  @MaxLength(160, { message: 'Tên doanh nghiệp tối đa 160 ký tự.' })
  company?: string;

  @IsOptional()
  @Transform(tidy)
  @IsString()
  @MaxLength(160, { message: '"Khách mời của" tối đa 160 ký tự.' })
  invitedBy?: string;
}

/**
 * Super admin tạo chỗ cho khách (điền tay hoặc từ thư mời): ghế trống và họ tên; SĐT,
 * chức vụ, doanh nghiệp, người mời. Ảnh chân dung (tùy chọn) đi kèm ở `photo`.
 */
export class AdminCreateGalaGuestDto extends GalaGuestExtraDto {
  @Matches(GALA_SEAT_ID_PATTERN, {
    message: 'Vui lòng chọn ghế trống cho khách.',
  })
  seatId!: string;

  // Chỉ bắt buộc họ tên; mọi ô khác bổ sung sau cũng được.
  @Transform(tidy)
  @IsString()
  @Matches(/\S/, { message: 'Vui lòng nhập họ tên khách.' })
  @MaxLength(120, { message: 'Họ tên tối đa 120 ký tự.' })
  fullName!: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string' || value.trim() === '') return undefined;
    return normalizeVietnamesePhone(value) ?? value;
  })
  @Matches(/^0[35789]\d{8}$/, {
    message: 'Số điện thoại chưa đúng (số di động 10 số), hoặc để trống.',
  })
  phoneNumber?: string;
}

/** Super admin bổ sung "khách mời của …" (và chức vụ, doanh nghiệp) cho khách đã có chỗ. */
export class UpdateGalaGuestInfoDto extends GalaGuestExtraDto {
  @Matches(GALA_SEAT_ID_PATTERN, {
    message: 'Mã ghế không hợp lệ (định dạng T01-S01).',
  })
  seatId!: string;

  @Matches(GALA_GUEST_KEY_PATTERN, {
    message: 'Thiếu thông tin khách. Vui lòng mở lại khách này.',
  })
  guestKey!: string;
}
