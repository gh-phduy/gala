import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { GALA_SEAT_ID_PATTERN } from '../constants/gala-event.constants';

const tidy = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value.normalize('NFC').replace(/\s+/g, ' ').trim()
    : value;
const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

/**
 * Super admin điền hoặc sửa đại diện của một bàn. Họ tên để trống là xóa đại diện.
 * `seatId` (tùy chọn) là ghế của người đại diện, phải thuộc đúng bàn này.
 */
export class SaveGalaTableRepDto {
  @Type(() => Number)
  @IsInt({ message: 'Số bàn không hợp lệ.' })
  @Min(1, { message: 'Số bàn không hợp lệ.' })
  @Max(99, { message: 'Số bàn không hợp lệ.' })
  tableNo!: number;

  @Transform(tidy)
  @IsString()
  @MaxLength(120, { message: 'Họ tên tối đa 120 ký tự.' })
  name!: string;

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
  @Matches(/^[0-9+().\s-]{0,30}$/, {
    message: 'Số điện thoại chỉ gồm chữ số (tối đa 30 ký tự).',
  })
  phone?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.normalize('NFC').trim() : value,
  )
  @IsString()
  @MaxLength(300, { message: 'Ghi chú tối đa 300 ký tự.' })
  note?: string;

  /** Ghi chú bàn công khai, hiện khi rê chuột vào bàn trên sơ đồ. */
  @IsOptional()
  @Transform(tidy)
  @IsString()
  @MaxLength(120, { message: 'Ghi chú bàn tối đa 120 ký tự.' })
  label?: string;

  /** Thành viên ACTA chọn qua tìm mã VN; một người được đại diện nhiều bàn. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(64)
  userId?: string;

  /** Mã VN của người đại diện (khách tại bàn hoặc thành viên tìm được). */
  @IsOptional()
  @Transform(tidy)
  @IsString()
  @MaxLength(30)
  actaCode?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(GALA_SEAT_ID_PATTERN, {
    message: 'Mã ghế không hợp lệ (định dạng T01-S01).',
  })
  seatId?: string;

  /**
   * Ghế trống trong bàn giữ cho người đại diện (mã ghế, ngăn bằng dấu phẩy).
   * Gửi thì đây là toàn bộ ghế giữ của bàn: ghế trống khác thôi giữ. Không gửi
   * thì không đổi ghế giữ.
   */
  @IsOptional()
  @IsString()
  @MaxLength(400)
  heldSeatIds?: string;
}
