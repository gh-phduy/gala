import { IsOptional, IsString, Length, Matches } from 'class-validator';
import {
  GALA_GUEST_KEY_PATTERN,
  GALA_SEAT_ID_PATTERN,
} from '../constants/gala-event.constants';

export class ReleaseGalaSeatDto {
  @Matches(GALA_SEAT_ID_PATTERN, {
    message: 'Mã ghế không hợp lệ (định dạng T01-S01).',
  })
  seatId!: string;

  /** Khách mà Super admin đang xem; ghế đã đổi người thì không thao tác. */
  @Matches(GALA_GUEST_KEY_PATTERN, {
    message: 'Thiếu thông tin khách. Vui lòng mở lại khách này.',
  })
  guestKey!: string;
}

export class ChangeGalaSeatDto extends ReleaseGalaSeatDto {
  @Matches(GALA_SEAT_ID_PATTERN, {
    message: 'Vui lòng chọn ghế muốn chuyển tới.',
  })
  toSeatId!: string;

  /** Có giá trị: hoán đổi với đúng khách này. Bỏ trống: ghế đích phải đang trống. */
  @IsOptional()
  @Matches(GALA_GUEST_KEY_PATTERN, {
    message: 'Thiếu thông tin khách ở ghế muốn đổi. Vui lòng chọn lại.',
  })
  toGuestKey?: string;
}

export class SearchGalaMembersDto {
  @IsString()
  @Length(2, 60, {
    message: 'Vui lòng nhập ít nhất 2 ký tự của mã VN hoặc tên.',
  })
  query!: string;
}

export class AssignGalaMemberDto {
  @Matches(GALA_SEAT_ID_PATTERN, {
    message: 'Mã ghế không hợp lệ (định dạng T01-S01).',
  })
  seatId!: string;

  @IsString()
  @Length(1, 64, { message: 'Vui lòng chọn thành viên.' })
  userId!: string;
}
