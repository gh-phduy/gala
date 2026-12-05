import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '../../shims/nest-common';
import { GalaEvent, Prisma } from '../../generated/prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../common/services/prisma.service';
import { normalizeVietnamesePhone } from '../../common/utils/vietnamese-phone.util';
import type { ArchiveUploadResult } from '../../logs-retention/archive-storage.adapter';
import { UploadthingStorageAdapter } from '../../logs-retention/uploadthing-storage.adapter';
import { sanitizeJpeg } from '../../thien-su/thien-su-attachment.helper';
import {
  buildInvitationSlug,
  buildTicketCode,
  GALA_ADMIN_LETTER_SOURCE,
  GALA_GUEST_BOOKING_SOURCE,
  GALA_GUEST_ERROR_CODES,
  GALA_GUEST_PHOTO_MIN_EDGE,
  GALA_GUEST_RETRY_WINDOW_MS,
  generateQrToken,
} from '../constants/gala-event.constants';
import { BookGalaGuestSeatDto } from '../dto/gala-event.dto';
import { AdminCreateGalaGuestDto } from '../dto/admin-gala-guest-letter.dto';
import { GalaEventService, GalaInvitationViewDto } from './gala-event.service';

interface GuestBooking {
  event: GalaEvent;
  seatId: string;
  fullName: string;
  phone: string;
}

/** Thông tin thêm khi Super admin tạo chỗ từ thư mời. */
interface GuestExtra {
  jobTitle: string;
  company: string;
  invitedBy: string;
}

type GalaDb = Pick<Prisma.TransactionClient, 'galaEventSeat' | 'actaUser'>;

type IssuedSeat = Prisma.GalaEventSeatGetPayload<{
  include: { invitation: true };
}>;

/** Giữ chỗ cho khách ngoài ACTA: họ tên, SĐT và ảnh chân dung, không tài khoản. */
@Injectable()
export class GalaGuestBookingService {
  private readonly logger = new Logger(GalaGuestBookingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly galaEventService: GalaEventService,
    private readonly storage: UploadthingStorageAdapter,
  ) {}

  async bookSeat(
    slug: string,
    dto: BookGalaGuestSeatDto,
    photo?: Express.Multer.File,
  ): Promise<GalaInvitationViewDto> {
    const portrait = this.readPortrait(photo);
    const event = await this.galaEventService.findEventOrThrow(slug);
    const booking: GuestBooking = {
      event,
      seatId: dto.seatId.trim().toUpperCase(),
      fullName: dto.fullName,
      phone: dto.phoneNumber,
    };

    // Kiểm tra trước khi tải ảnh: yêu cầu bị từ chối không tốn chỗ trong kho ảnh.
    const issued = await this.findIssuedOrAssertBookable(this.prisma, booking);
    if (issued) return this.toView(issued, event);

    const uploaded = await this.uploadPortrait(portrait);
    let seat: IssuedSeat;
    try {
      seat = await this.claimSeat(booking, uploaded.fileUrl);
    } catch (error: unknown) {
      await this.discardUnusedPortrait(uploaded);
      throw error;
    }
    // Hai yêu cầu giống hệt nhau tới cùng lúc: yêu cầu sau nhận thiệp của yêu
    // cầu trước nên ảnh của nó không được dùng.
    if (seat.photoKey !== uploaded.fileUrl) {
      await this.discardUnusedPortrait(uploaded);
    }
    return this.toView(seat, event);
  }

  /**
   * Super admin tạo chỗ cho khách ngoài ACTA từ thư mời. Cùng các kiểm tra như
   * khách tự đặt (ghế trống, SĐT chưa giữ chỗ); ảnh chân dung không bắt buộc.
   * Trả về mã ghế; route đọc lại khách để trả về.
   */
  async adminCreateGuest(
    slug: string,
    adminId: string,
    dto: AdminCreateGalaGuestDto,
    photo?: Express.Multer.File,
  ): Promise<{ seatId: string }> {
    const portrait = photo?.buffer?.length ? this.readPortrait(photo) : null;
    const event = await this.galaEventService.findEventOrThrow(slug);
    const booking: GuestBooking = {
      event,
      seatId: dto.seatId.trim().toUpperCase(),
      fullName: dto.fullName,
      phone: dto.phoneNumber ?? '',
    };
    const extra: GuestExtra = {
      jobTitle: dto.jobTitle ?? '',
      company: dto.company ?? '',
      invitedBy: dto.invitedBy ?? '',
    };

    try {
      await this.findIssuedOrAssertBookable(this.prisma, booking);
    } catch (error: unknown) {
      throw this.adminWording(error);
    }

    const uploaded = portrait ? await this.uploadPortrait(portrait) : null;
    try {
      await this.claimSeat(
        booking,
        uploaded?.fileUrl ?? '',
        extra,
        GALA_ADMIN_LETTER_SOURCE,
      );
    } catch (error: unknown) {
      if (uploaded) await this.discardUnusedPortrait(uploaded);
      throw this.adminWording(error);
    }
    this.logger.log(
      `Super admin ${adminId} tạo chỗ ${booking.seatId} từ thư mời (${slug})`,
    );
    return { seatId: booking.seatId };
  }

  /** Câu báo lỗi cho khách tự đặt không hợp với người đang ở trang quản lý. */
  private adminWording(error: unknown): unknown {
    if (!(error instanceof ConflictException)) return error;
    const code = (error.getResponse?.() as { code?: string } | undefined)?.code;
    if (code === GALA_GUEST_ERROR_CODES.PHONE_HAS_ACCOUNT) {
      return new ConflictException(
        'SĐT này là của một thành viên ACTA. Hãy dùng "Thêm người" ở ghế trống để gán thành viên, rồi bổ sung thư mời cho họ.',
      );
    }
    if (code === GALA_GUEST_ERROR_CODES.PHONE_ALREADY_BOOKED) {
      return new ConflictException(
        'SĐT này đã giữ một chỗ. Tìm khách đó và bổ sung thư mời cho họ thay vì tạo chỗ mới.',
      );
    }
    return error;
  }

  private claimSeat(
    booking: GuestBooking,
    photoUrl: string,
    extra: GuestExtra = { jobTitle: '', company: '', invitedBy: '' },
    createdBy: string = GALA_GUEST_BOOKING_SOURCE,
  ): Promise<IssuedSeat> {
    const { event, seatId, fullName, phone } = booking;
    return this.prisma.$transaction(async (tx) => {
      // Xếp hàng theo SĐT: cùng một số gửi cho hai ghế thì chỉ một ghế được giữ.
      // Không có SĐT (admin chỉ nhập tên) thì xếp hàng theo ghế.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`gala-guest:${event.id}:${phone || seatId}`}))`;

      const issued = await this.findIssuedOrAssertBookable(tx, booking);
      if (issued) return issued;

      const invitationSlug = buildInvitationSlug(fullName, '', seatId);
      const target = await tx.galaEventSeat.findFirst({
        where: { id: seatId, eventId: event.id },
        select: { heldFor: true },
      });
      // Ghi có điều kiện: hai khách chọn cùng ghế thì chỉ một người giữ được.
      const claimed = await tx.galaEventSeat.updateMany({
        where: { id: seatId, eventId: event.id, registered: false },
        data: {
          registered: true,
          name: fullName,
          phone,
          photoKey: photoUrl,
          jobTitle: extra.jobTitle,
          company: extra.company,
          // Ghế đang giữ cho người đại diện: mặc định là khách mời của người đó.
          invitedBy: extra.invitedBy || target?.heldFor || '',
          heldFor: '',
          invitationSlug,
          registeredAt: new Date(),
        },
      });
      if (claimed.count === 0) throw this.seatTaken();

      await tx.galaInvitation.create({
        data: {
          eventId: event.id,
          seatId,
          fullName,
          slug: invitationSlug,
          ticketCode: buildTicketCode(seatId),
          qrToken: generateQrToken(),
          rsvpStatus: 'attending',
          createdBy,
        },
      });
      return tx.galaEventSeat.findUniqueOrThrow({
        where: { id: seatId },
        include: { invitation: true },
      });
    });
  }

  /**
   * Trả về ghế đã cấp nếu đây là lần gửi lại của chính khách đó (ghế đã giữ
   * nhưng mất mạng nên chưa nhận được thiệp), ném lỗi nếu không được giữ chỗ,
   * `null` nếu giữ được.
   */
  private async findIssuedOrAssertBookable(
    db: GalaDb,
    { event, seatId, fullName, phone }: GuestBooking,
  ): Promise<IssuedSeat | null> {
    const seat = await db.galaEventSeat.findFirst({
      where: { id: seatId, eventId: event.id },
      include: { invitation: true },
    });
    if (!seat) throw new NotFoundException('Không tìm thấy vị trí ghế này.');

    if (
      seat.registered &&
      seat.invitation?.createdBy === GALA_GUEST_BOOKING_SOURCE &&
      seat.phone === phone &&
      seat.name === fullName &&
      seat.registeredAt &&
      Date.now() - seat.registeredAt.getTime() < GALA_GUEST_RETRY_WINDOW_MS
    ) {
      return seat;
    }

    // Web này chỉ biết các tài khoản ACTA đã từng đăng nhập ở đây (bảng
    // gala_acta_users), không tra được cả cơ sở dữ liệu ACTA.
    // Admin thêm khách chỉ có tên: không có SĐT để kiểm trùng.
    if (!phone) {
      if (seat.registered) throw this.seatTaken();
      return null;
    }

    const account = await db.actaUser.findFirst({
      where: { phoneNumber: phone },
      select: { id: true },
    });
    if (account) {
      throw new ConflictException({
        message:
          'Số điện thoại này đã có tài khoản ACTA. Vui lòng đăng nhập để giữ chỗ hoặc mở lại thiệp.',
        code: GALA_GUEST_ERROR_CODES.PHONE_HAS_ACCOUNT,
      });
    }

    const registered = await db.galaEventSeat.findMany({
      where: { eventId: event.id, registered: true },
      select: { id: true, phone: true, userId: true, actaCode: true },
    });
    const phones = await this.galaEventService.resolveTicketPhones(
      db,
      registered,
    );
    if (
      registered.some(
        ({ id }) => normalizeVietnamesePhone(phones.get(id)) === phone,
      )
    ) {
      throw new ConflictException({
        message:
          'Số điện thoại này đã giữ một chỗ. Cần mở lại thiệp hoặc đổi chỗ, vui lòng nhắn Ban tổ chức.',
        code: GALA_GUEST_ERROR_CODES.PHONE_ALREADY_BOOKED,
      });
    }

    if (seat.registered) throw this.seatTaken();
    return null;
  }

  private seatTaken(): ConflictException {
    return new ConflictException({
      message:
        'Ghế này vừa có khách khác đăng ký. Vui lòng chọn ghế còn trống.',
      code: GALA_GUEST_ERROR_CODES.SEAT_TAKEN,
    });
  }

  /**
   * Chỉ nhận JPEG do web tạo lại. `sanitizeJpeg` kiểm tra cấu trúc tệp và gỡ
   * EXIF (kể cả tọa độ chụp) vì ảnh sẽ hiện công khai trên sơ đồ bàn.
   */
  private readPortrait(photo?: Express.Multer.File): Buffer {
    if (!photo?.buffer?.length) {
      throw new BadRequestException('Vui lòng thêm ảnh chân dung.');
    }
    const result = sanitizeJpeg(photo.buffer);
    if ('reject' in result) {
      throw new BadRequestException(
        'Chưa đọc được ảnh này. Vui lòng chọn ảnh chân dung khác.',
      );
    }
    if (Math.min(result.width, result.height) < GALA_GUEST_PHOTO_MIN_EDGE) {
      throw new BadRequestException(
        'Ảnh hơi nhỏ nên khó nhận ra khuôn mặt. Vui lòng chọn ảnh lớn hơn.',
      );
    }
    return Buffer.from(result.jpeg);
  }

  private async uploadPortrait(portrait: Buffer): Promise<ArchiveUploadResult> {
    try {
      return await this.storage.upload(
        portrait,
        `gala-chan-dung-${randomUUID()}.jpg`,
        'image/jpeg',
      );
    } catch (error: unknown) {
      this.logger.error(
        `Tải ảnh khách Gala thất bại: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
      );
      throw new InternalServerErrorException('Chưa lưu được ảnh chân dung.');
    }
  }

  /**
   * Xóa ảnh không dùng tới. Hỏi lại DB trước khi xóa: nếu lỗi xảy ra sau khi
   * giao dịch đã ghi xong thì ảnh đang thuộc về một ghế. Không bao giờ ném lỗi.
   */
  private async discardUnusedPortrait(
    uploaded: ArchiveUploadResult,
  ): Promise<void> {
    try {
      const inUse = await this.prisma.galaEventSeat.count({
        where: { photoKey: uploaded.fileUrl },
      });
      if (inUse === 0) await this.storage.delete(uploaded.fileKey);
    } catch (error: unknown) {
      this.logger.warn(
        `Chưa dọn được ảnh khách Gala ${uploaded.fileKey}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private toView(seat: IssuedSeat, event: GalaEvent): GalaInvitationViewDto {
    if (!seat.invitation) {
      throw new NotFoundException('Không tìm thấy thiệp mời.');
    }
    return this.galaEventService.toInvitationView(
      seat.invitation,
      seat,
      event,
      true,
    );
  }
}
