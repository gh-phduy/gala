import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { GALA_STALL_ID_PATTERN } from '../constants/gala-event.constants';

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
