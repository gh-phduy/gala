import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { GALA_GUEST_KEY_PATTERN } from '../constants/gala-event.constants';

export class LookupGalaPhoneDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập số điện thoại trên thiệp.' })
  @MaxLength(30)
  phoneNumber!: string;
}

export class ConfirmGalaCheckInDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn vị trí ghế.' })
  @MaxLength(32)
  @Matches(/^T\d{2}-S\d{2}$/i, {
    message: 'Mã ghế không hợp lệ (định dạng T01-S01).',
  })
  seatId!: string;

  /** Bắt buộc khi hệ thống có SĐT của khách; service tự đối chiếu lại. */
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phoneNumber?: string;

  /** Khách đang xem; ghế vừa đổi người thì không xác nhận nhầm. */
  @IsOptional()
  @Matches(GALA_GUEST_KEY_PATTERN)
  guestKey?: string;
}

export class UndoGalaCheckInDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn vị trí ghế.' })
  @MaxLength(32)
  @Matches(/^T\d{2}-S\d{2}$/i, {
    message: 'Mã ghế không hợp lệ (định dạng T01-S01).',
  })
  seatId!: string;

  @IsOptional()
  @Matches(GALA_GUEST_KEY_PATTERN)
  guestKey?: string;
}

export class AdminGalaGuestsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsIn(['all', 'checked_in', 'pending'])
  status?: 'all' | 'checked_in' | 'pending';
}
