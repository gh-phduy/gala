import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '../../shims/nest-common';
import { GalaEventSeat, GalaInvitation, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../common/services/prisma.service';
import { normalizeVietnamesePhone } from '../../common/utils/vietnamese-phone.util';
import {
  buildGalaGuestKey,
  buildTicketCode,
  GALA_ADMIN_LETTER_SOURCE,
  GALA_GUEST_BOOKING_SOURCE,
  resolveGalaPhotoUrl,
  stripVietnameseDiacritics,
} from '../constants/gala-event.constants';
import {
  AdminGalaGuestsQueryDto,
  ConfirmGalaCheckInDto,
  LookupGalaPhoneDto,
  UndoGalaCheckInDto,
} from '../dto/admin-gala-check-in.dto';
import { isSameGalaPhone } from '../gala-member.util';
import { holdGalaSeatMap } from '../gala-seat-map-lock.util';
import { GalaEventService } from './gala-event.service';

export interface GalaAdminGuestDto {
  seatId: string;
  /** Gửi lại khi thao tác, để không áp nhầm cho người vừa chuyển tới ghế này. */
  guestKey: string;
  tableNo: number;
  seatNo: number;
  fullName: string;
  actaCode: string;
  /** Khách ngoài ACTA tự giữ chỗ nên không có mã ACTA. */
  isExternalGuest: boolean;
  phoneNumber: string;
  company: string;
  jobTitle: string;
  /** "Khách mời của …" (người giới thiệu). */
  invitedBy: string;
  province: string;
  photoUrl: string;
  ticketCode: string;
  registeredAt: Date | null;
  checkedIn: boolean;
  checkedInAt: Date | null;
  checkedInByName: string | null;
}

/**
 * Bàn soát vé của admin: tra SĐT trên thiệp, đối chiếu chân dung, xác nhận và
 * hoàn tác "đã hiện diện". Quyền được kiểm ở controller.
 */
@Injectable()
export class GalaCheckInService {
  private readonly logger = new Logger(GalaCheckInService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly galaEventService: GalaEventService,
  ) {}

  private toAdminGuestDto(
    seat: GalaEventSeat & { invitation?: GalaInvitation | null },
    phoneNumber: string,
  ): GalaAdminGuestDto {
    return {
      seatId: seat.id,
      guestKey: buildGalaGuestKey(seat),
      tableNo: seat.tableNo,
      seatNo: seat.seatNo,
      fullName: seat.name || seat.invitation?.fullName || 'Khách mời ACTA',
      actaCode: (seat.actaCode || seat.invitation?.code || '').toUpperCase(),
      isExternalGuest:
        seat.invitation?.createdBy === GALA_GUEST_BOOKING_SOURCE ||
        seat.invitation?.createdBy === GALA_ADMIN_LETTER_SOURCE,
      phoneNumber,
      company: seat.company || '',
      jobTitle: seat.jobTitle || '',
      invitedBy: seat.invitedBy || '',
      province: seat.province || '',
      photoUrl: resolveGalaPhotoUrl(seat.photoKey),
      ticketCode: seat.invitation?.ticketCode || buildTicketCode(seat.id),
      registeredAt: seat.registeredAt ?? null,
      checkedIn: Boolean(seat.checkedInAt),
      checkedInAt: seat.checkedInAt ?? null,
      checkedInByName: seat.checkedInByName ?? null,
    };
  }

  private async getAdminCheckInStats(eventId: string) {
    const [totalSeats, registered, checkedIn] = await Promise.all([
      this.prisma.galaEventSeat.count({ where: { eventId } }),
      this.prisma.galaEventSeat.count({
        where: { eventId, registered: true },
      }),
      this.prisma.galaEventSeat.count({
        where: { eventId, registered: true, checkedInAt: { not: null } },
      }),
    ]);
    return {
      totalSeats,
      registered,
      checkedIn,
      pendingCheckIn: Math.max(0, registered - checkedIn),
    };
  }

  /**
   * Một SĐT có thể ứng với nhiều ghế (một mã ACTA giữ chỗ cho nhiều người), nên
   * trả về mọi ghế khớp để người soát vé chọn theo ảnh chân dung.
   */
  async lookupAdminGuestsByPhone(slug: string, dto: LookupGalaPhoneDto) {
    const digits = dto.phoneNumber.replace(/\D/g, '');
    if (!normalizeVietnamesePhone(dto.phoneNumber) && digits.length < 8) {
      throw new BadRequestException(
        'Số điện thoại chưa đúng. Vui lòng nhập đủ 10 số như trên thiệp.',
      );
    }
    const event = await this.galaEventService.findEventOrThrow(slug);
    const seats = await this.prisma.galaEventSeat.findMany({
      where: { eventId: event.id, registered: true },
      include: { invitation: true },
      orderBy: [{ tableNo: 'asc' }, { seatNo: 'asc' }],
    });
    const phones = await this.galaEventService.resolveTicketPhones(
      this.prisma,
      seats,
    );

    return {
      guests: seats
        .filter((seat) => isSameGalaPhone(dto.phoneNumber, phones.get(seat.id)))
        .map((seat) => this.toAdminGuestDto(seat, phones.get(seat.id) ?? '')),
    };
  }

  async getAdminGuest(slug: string, seatId: string) {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const seat = await this.prisma.galaEventSeat.findFirst({
      where: {
        eventId: event.id,
        id: seatId.trim().toUpperCase(),
        registered: true,
      },
      include: { invitation: true },
    });
    if (!seat) {
      throw new NotFoundException('Ghế này chưa có khách đăng ký.');
    }
    const phones = await this.galaEventService.resolveTicketPhones(
      this.prisma,
      [seat],
    );
    return { guest: this.toAdminGuestDto(seat, phones.get(seat.id) ?? '') };
  }

  async confirmAdminCheckIn(
    slug: string,
    adminId: string,
    dto: ConfirmGalaCheckInDto,
  ) {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const normalizedSeatId = dto.seatId.trim().toUpperCase();

    const guest = await this.prisma.$transaction(async (tx) => {
      await holdGalaSeatMap(tx, event.id);
      const seat = await tx.galaEventSeat.findFirst({
        where: { eventId: event.id, id: normalizedSeatId },
        include: { invitation: true },
      });
      if (!seat || !seat.registered) {
        throw new NotFoundException(
          'Không tìm thấy khách mời đã đăng ký tại vị trí ghế này.',
        );
      }
      this.galaEventService.assertSameGuest(seat, dto.guestKey);

      // Khách chưa có SĐT trong hệ thống thì không có gì để đối chiếu: người soát
      // vé xác nhận bằng ảnh, họ tên và mã ACTA.
      const ticketPhone =
        (await this.galaEventService.resolveTicketPhones(tx, [seat])).get(
          seat.id,
        ) ?? '';
      // Từ 05/12/2026 xác nhận có mặt không bắt buộc SĐT; có gõ số thì vẫn đối chiếu.
      if (
        ticketPhone &&
        dto.phoneNumber?.trim() &&
        !isSameGalaPhone(dto.phoneNumber, ticketPhone)
      ) {
        throw new BadRequestException(
          'Số điện thoại không khớp với khách tại ghế này. Vui lòng kiểm tra lại thiệp.',
        );
      }

      if (seat.checkedInAt) {
        throw new ConflictException(
          `Quý khách ${seat.name} đã hiện diện trước đó${
            seat.checkedInByName
              ? ` (đón tiếp bởi ${seat.checkedInByName})`
              : ''
          }.`,
        );
      }

      const admin = await tx.actaUser.findUnique({
        where: { id: adminId },
        select: { fullName: true },
      });
      const adminName = (admin?.fullName || 'Ban tổ chức').trim().slice(0, 120);
      const now = new Date();

      // Ghi có điều kiện: hai cửa bấm cùng lúc thì chỉ một cửa xác nhận được.
      const claimed = await tx.galaEventSeat.updateMany({
        where: { id: seat.id, registered: true, checkedInAt: null },
        data: {
          checkedInAt: now,
          checkedInById: adminId,
          checkedInByName: adminName,
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException(
          `Quý khách ${seat.name} vừa được xác nhận ở cửa khác.`,
        );
      }

      let invitation = seat.invitation;
      if (!invitation) {
        invitation = await this.galaEventService.ensureInvitationForSeat(
          tx,
          event,
          seat,
          seat.userId,
        );
      }

      const updatedInvitation = await tx.galaInvitation.update({
        where: { id: invitation.id },
        data: {
          checkedInAt: now,
          checkedInById: adminId,
          checkedInByName: adminName,
        },
      });

      return this.toAdminGuestDto(
        {
          ...seat,
          checkedInAt: now,
          checkedInById: adminId,
          checkedInByName: adminName,
          invitation: updatedInvitation,
        },
        ticketPhone,
      );
    });

    this.logger.log(`${adminId} xác nhận có mặt ${guest.seatId} (${slug})`);
    const stats = await this.getAdminCheckInStats(event.id);
    return { guest, stats };
  }

  /** Ai cũng soát vé được thì ai cũng hoàn tác được, nên phải ghi lại người làm. */
  async undoAdminCheckIn(
    slug: string,
    adminId: string,
    dto: UndoGalaCheckInDto,
  ) {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const normalizedSeatId = dto.seatId.trim().toUpperCase();
    let previousBy: string | null = null;

    const guest = await this.prisma.$transaction(async (tx) => {
      await holdGalaSeatMap(tx, event.id);
      const seat = await tx.galaEventSeat.findFirst({
        where: { eventId: event.id, id: normalizedSeatId },
        include: { invitation: true },
      });
      if (!seat || !seat.registered) {
        throw new NotFoundException('Không tìm thấy vị trí ghế này.');
      }
      this.galaEventService.assertSameGuest(seat, dto.guestKey);
      previousBy = seat.checkedInByName;

      const updatedSeat = await tx.galaEventSeat.update({
        where: { id: seat.id },
        data: {
          checkedInAt: null,
          checkedInById: null,
          checkedInByName: null,
        },
      });

      let updatedInvitation = seat.invitation;
      if (seat.invitation) {
        updatedInvitation = await tx.galaInvitation.update({
          where: { id: seat.invitation.id },
          data: {
            checkedInAt: null,
            checkedInById: null,
            checkedInByName: null,
          },
        });
      }

      const phones = await this.galaEventService.resolveTicketPhones(tx, [
        updatedSeat,
      ]);
      return this.toAdminGuestDto(
        { ...updatedSeat, invitation: updatedInvitation },
        phones.get(updatedSeat.id) ?? '',
      );
    });

    this.logger.log(
      `${adminId} hoàn tác có mặt ${guest.seatId} (${slug}), trước đó do ${previousBy ?? 'không rõ'} xác nhận`,
    );
    const stats = await this.getAdminCheckInStats(event.id);
    return { guest, stats };
  }

  async listAdminGuests(slug: string, query: AdminGalaGuestsQueryDto) {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const q = stripVietnameseDiacritics(query.q || '')
      .toLowerCase()
      .trim();
    const status = query.status || 'all';

    const where: Prisma.GalaEventSeatWhereInput = {
      eventId: event.id,
      registered: true,
    };
    if (status === 'checked_in') {
      where.checkedInAt = { not: null };
    } else if (status === 'pending') {
      where.checkedInAt = null;
    }

    const [seats, stats] = await Promise.all([
      this.prisma.galaEventSeat.findMany({
        where,
        include: { invitation: true },
        orderBy: [
          { checkedInAt: 'desc' },
          { tableNo: 'asc' },
          { seatNo: 'asc' },
        ],
      }),
      this.getAdminCheckInStats(event.id),
    ]);

    const phones = await this.galaEventService.resolveTicketPhones(
      this.prisma,
      seats,
    );
    const filtered = q
      ? seats.filter((s) => {
          const tablePadded = String(s.tableNo).padStart(2, '0');
          const hay = stripVietnameseDiacritics(
            `${s.name} ${s.actaCode} ${phones.get(s.id) ?? ''} ${s.company} ban ${s.tableNo} ban ${tablePadded} ghe ${s.seatNo} ${s.id}`,
          ).toLowerCase();
          return hay.includes(q);
        })
      : seats;

    return {
      stats,
      guests: filtered.map((s) =>
        this.toAdminGuestDto(s, phones.get(s.id) ?? ''),
      ),
    };
  }
}
