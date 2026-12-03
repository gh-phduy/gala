import { IsBoolean } from 'class-validator';

/** Super admin bật/tắt thư mời trên web Đại hội. */
export class SetGalaInvitationEnabledDto {
  @IsBoolean({ message: 'Vui lòng chọn bật hoặc tắt thư mời.' })
  enabled!: boolean;
}
