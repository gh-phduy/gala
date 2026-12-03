import { ArrayMaxSize, ArrayUnique, IsArray, Matches } from 'class-validator';
import {
  GALA_GUEST_KEY_PATTERN,
  GALA_SEAT_ID_PATTERN,
} from '../constants/gala-event.constants';

export class ApplyGalaSeatSyncDto {
  /** Bản xem trước mà Super admin đã duyệt; dữ liệu đã đổi thì không ghi. */
  @Matches(GALA_GUEST_KEY_PATTERN, {
    message: 'Thiếu bản xem trước. Vui lòng tải lại dữ liệu.',
  })
  previewKey!: string;

  /** Ghế của những khách mới được chọn để thêm. */
  @IsArray()
  @ArrayMaxSize(2000)
  @ArrayUnique()
  @Matches(GALA_SEAT_ID_PATTERN, {
    each: true,
    message: 'Mã ghế không hợp lệ (định dạng T01-S01).',
  })
  newGuestSeatIds!: string[];
}
