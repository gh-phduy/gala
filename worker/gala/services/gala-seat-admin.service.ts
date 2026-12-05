import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '../../shims/nest-common';
import {
  GalaEventSeat,
  GalaInvitation,
  Prisma,
} from '../../generated/prisma/client';
import { PrismaService } from '../../common/services/prisma.service';
import {
  buildInvitationSlug,
  buildTicketCode,
  GALA_ADMIN_ASSIGN_SOURCE,
  generateQrToken,
  resolveGalaPhotoUrl,
} from '../constants/gala-event.constants';
import {
  AssignGalaMemberDto,
  ChangeGalaSeatDto,
  ReleaseGalaSeatDto,
  SearchGalaMembersDto,
} from '../dto/admin-gala-seat.dto';
import { UpdateGalaGuestInfoDto } from '../dto/admin-gala-guest-letter.dto';
import { ClearGalaTableDto } from '../dto/admin-gala-seat.dto';
import {
  MEMBER_SELECT,
  memberSeatFields,
  parseMemberQuery,
  pickMemberSeat,
} from '../gala-member.util';
import { lockGalaSeatMap } from '../gala-seat-map-lock.util';
import { GalaAdminGuestDto, GalaCheckInService } from './gala-check-in.service';
import { GalaEventService } from './gala-event.service';

/** Mọi cột thuộc về khách, không thuộc về vị trí ghế. Đổi chỗ chuyển đúng các cột này. */
const EMPTY_SEAT = {
  registered: false,
  userId: null,
  name: '',
  company: '',
  jobTitle: '',
  companyDesc: '',
  invitedBy: '',
  heldFor: '',
  phone: '',
  email: '',
  actaCode: '',
  province: '',
  photoKey: '',
  invitationSlug: null,
  registeredAt: null,
  checkedInAt: null,
  checkedInById: null,
  checkedInByName: null,
} satisfies Prisma.GalaEventSeatUncheckedUpdateManyInput;

type SeatGuest = Pick<GalaEventSeat, keyof typeof EMPTY_SEAT>;
type SeatWithInvitation = GalaEventSeat & { invitation: GalaInvitation | null };

function pickGuest(seat: GalaEventSeat): SeatGuest {
  return {
    registered: seat.registered,
    userId: seat.userId,
    name: seat.name,
    company: seat.company,
    jobTitle: seat.jobTitle,
    companyDesc: seat.companyDesc,
    invitedBy: seat.invitedBy,
    heldFor: seat.heldFor,
    phone: seat.phone,
    email: seat.email,
    actaCode: seat.actaCode,
    province: seat.province,
    photoKey: seat.photoKey,
    invitationSlug: seat.invitationSlug,
    registeredAt: seat.registeredAt,
    checkedInAt: seat.checkedInAt,
    checkedInById: seat.checkedInById,
    checkedInByName: seat.checkedInByName,
  };
}

function seatLabel(seat: Pick<GalaEventSeat, 'tableNo' | 'seatNo'>): string {
  return `Bàn ${String(seat.tableNo).padStart(2, '0')} · Ghế ${seat.seatNo}`;
}

/** Lấy rộng hơn số hiện ra để mã trùng khớp đúng luôn được xếp lên đầu. */
const MEMBER_SEARCH_POOL = 30;
const MEMBER_SEARCH_LIMIT = 8;

export interface GalaMemberOption {
  userId: string;
  fullName: string;
  actaCode: string;
  company: string;
  province: string;
  photoUrl: string;
  /** 3 số cuối SĐT, để phân biệt người trùng tên. */
  phoneTail: string;
  /** Ghế thành viên đang giữ, nếu có. */
  seat: { seatId: string; tableNo: number; seatNo: number } | null;
}

/** Super admin đổi chỗ và xóa chỗ của khách. Quyền được kiểm ở controller. */
@Injectable()
export class GalaSeatAdminService {
  private readonly logger = new Logger(GalaSeatAdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly galaEventService: GalaEventService,
    private readonly checkInService: GalaCheckInService,
  ) {}

  /**
   * Xóa chỗ: ghế trống lại và thiệp hết hiệu lực. Phải xóa hẳn thiệp vì
   * `seatId` và `ticketCode` là duy nhất, còn thiệp thì không ai đặt lại được
   * ghế này. Không xóa tệp ảnh: ảnh của thành viên là ảnh đại diện tài khoản,
   * và kho ảnh dùng chung giữa các môi trường.
   */
  async releaseSeat(
    slug: string,
    adminId: string,
    dto: ReleaseGalaSeatDto,
  ): Promise<{ seatId: string }> {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const seatId = dto.seatId.trim().toUpperCase();

    await this.prisma.$transaction(async (tx) => {
      const seats = await this.lockSeats(tx, event.id, [seatId]);
      const seat = this.getOccupiedSeat(seats, seatId, dto.guestKey);
      if (seat.checkedInAt) {
        throw new ConflictException(
          'Khách này đã có mặt. Vui lòng hoàn tác có mặt trước khi xóa chỗ.',
        );
      }
      await tx.galaInvitation.deleteMany({
        where: { eventId: event.id, seatId },
      });
      await tx.galaEventSeat.update({
        where: { id: seatId },
        data: EMPTY_SEAT,
      });
    });

    this.logger.log(`Super admin ${adminId} xóa chỗ ${seatId} (${slug})`);
    return { seatId };
  }

  /**
   * Bổ sung "khách mời của …" (và chức vụ, doanh nghiệp nếu gửi kèm) cho khách
   * đang có chỗ, thường đọc từ ảnh thư mời của họ.
   */
  async updateGuestInfo(
    slug: string,
    adminId: string,
    dto: UpdateGalaGuestInfoDto,
  ): Promise<{ guest: GalaAdminGuestDto }> {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const seatId = dto.seatId.trim().toUpperCase();

    await this.prisma.$transaction(async (tx) => {
      const seats = await this.lockSeats(tx, event.id, [seatId]);
      this.getOccupiedSeat(seats, seatId, dto.guestKey);
      await tx.galaEventSeat.update({
        where: { id: seatId },
        data: {
          ...(dto.invitedBy !== undefined ? { invitedBy: dto.invitedBy } : {}),
          ...(dto.jobTitle !== undefined ? { jobTitle: dto.jobTitle } : {}),
          ...(dto.company !== undefined ? { company: dto.company } : {}),
        },
      });
    });

    this.logger.log(
      `Super admin ${adminId} bổ sung thông tin khách ${seatId} (${slug})`,
    );
    return this.checkInService.getAdminGuest(slug, seatId);
  }

  /**
   * Xóa hết khách của một bàn như "Xóa chỗ" từng ghế: thiệp hết hiệu lực, ghế
   * trống lại. Khách đã có mặt được giữ lại (phải hoàn tác có mặt trước). Đại
   * diện bàn và ghế đang giữ (chưa có khách) không đổi.
   */
  async clearTable(
    slug: string,
    adminId: string,
    dto: ClearGalaTableDto,
  ): Promise<{ cleared: number; keptCheckedIn: number }> {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const ids = (
      await this.prisma.galaEventSeat.findMany({
        where: { eventId: event.id, tableNo: dto.tableNo },
        select: { id: true },
      })
    ).map((seat) => seat.id);
    if (ids.length === 0) {
      throw new NotFoundException('Không tìm thấy bàn này.');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const seats = await this.lockSeats(tx, event.id, ids);
      const taken = [...seats.values()].filter((seat) => seat.registered);
      const clear = taken.filter((seat) => !seat.checkedInAt).map((s) => s.id);
      if (clear.length) {
        await tx.galaInvitation.deleteMany({
          where: { eventId: event.id, seatId: { in: clear } },
        });
        await tx.galaEventSeat.updateMany({
          where: { eventId: event.id, id: { in: clear } },
          data: EMPTY_SEAT,
        });
      }
      return {
        cleared: clear.length,
        keptCheckedIn: taken.length - clear.length,
      };
    });

    this.logger.log(
      `Super admin ${adminId} xóa ${result.cleared} khách của bàn ${dto.tableNo} (${slug})`,
    );
    return result;
  }

  /**
   * Chuyển khách sang ghế trống, hoặc hoán đổi với khách ở ghế đích. SĐT, ảnh,
   * trạng thái có mặt và link thiệp đi theo khách.
   */
  async changeSeat(
    slug: string,
    adminId: string,
    dto: ChangeGalaSeatDto,
  ): Promise<{ guest: GalaAdminGuestDto }> {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const fromId = dto.seatId.trim().toUpperCase();
    const toId = dto.toSeatId.trim().toUpperCase();
    if (fromId === toId) {
      throw new BadRequestException('Vui lòng chọn một ghế khác.');
    }

    const isSwap = await this.prisma.$transaction(async (tx) => {
      const seats = await this.lockSeats(tx, event.id, [fromId, toId]);
      const from = this.getOccupiedSeat(seats, fromId, dto.guestKey);
      const to = seats.get(toId);
      if (!to) {
        throw new NotFoundException(
          'Không tìm thấy vị trí ghế muốn chuyển tới.',
        );
      }
      // Ghế đích phải đúng như lúc Super admin bấm: đang trống thì vẫn trống,
      // đang có khách thì vẫn là khách đó. Không tự biến chuyển chỗ thành hoán đổi.
      if (dto.toGuestKey) {
        this.getOccupiedSeat(seats, toId, dto.toGuestKey);
      } else if (to.registered) {
        throw new ConflictException(
          `${seatLabel(to)} vừa có khách giữ. Vui lòng chọn lại.`,
        );
      }

      const moves = [
        { guest: pickGuest(from), invitation: from.invitation, toId },
        ...(to.registered
          ? [{ guest: pickGuest(to), invitation: to.invitation, toId: fromId }]
          : []),
      ];

      // Gỡ cả hai bên trước rồi mới xếp lại: mỗi tài khoản chỉ giữ một ghế, mỗi
      // ghế và mã vé chỉ thuộc một thiệp, các ràng buộc này kiểm ngay từng lệnh.
      await tx.galaEventSeat.updateMany({
        where: { eventId: event.id, id: { in: [fromId, toId] } },
        data: EMPTY_SEAT,
      });
      for (const { invitation } of moves) {
        if (!invitation) continue;
        await tx.galaInvitation.update({
          where: { id: invitation.id },
          data: { seatId: null, ticketCode: `TAM-${invitation.id}` },
        });
      }
      for (const { guest, invitation, toId: seatId } of moves) {
        await tx.galaEventSeat.update({ where: { id: seatId }, data: guest });
        if (!invitation) continue;
        await tx.galaInvitation.update({
          where: { id: invitation.id },
          data: { seatId, ticketCode: buildTicketCode(seatId) },
        });
      }
      return moves.length === 2;
    });

    this.logger.log(
      `Super admin ${adminId} ${isSwap ? 'hoán đổi' : 'chuyển'} chỗ ${fromId} -> ${toId} (${slug})`,
    );
    return this.checkInService.getAdminGuest(slug, toId);
  }

  /**
   * Tìm thành viên theo mã VN hoặc tên để gán vào ghế. Không trả SĐT hay email,
   * chỉ 3 số cuối để phân biệt người trùng tên.
   */
  async searchMembers(
    slug: string,
    dto: SearchGalaMembersDto,
  ): Promise<{ members: GalaMemberOption[] }> {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const { codeTerm, exactCode, nameTerm } = parseMemberQuery(dto.query);
    if (!codeTerm && !nameTerm) return { members: [] };

    const exactUsers = exactCode
      ? await this.prisma.actaUser.findMany({
          where: {
            referenceId: { equals: exactCode, mode: 'insensitive' },
          },
          select: MEMBER_SELECT,
        })
      : [];
    const similarUsers = await this.prisma.actaUser.findMany({
      where: {
        OR: [
          ...(codeTerm
            ? [
                {
                  referenceId: {
                    contains: codeTerm,
                    mode: 'insensitive' as const,
                  },
                },
              ]
            : []),
          ...(nameTerm
            ? [
                {
                  fullName: {
                    contains: nameTerm,
                    mode: 'insensitive' as const,
                  },
                },
              ]
            : []),
        ],
      },
      select: MEMBER_SELECT,
      take: MEMBER_SEARCH_POOL,
    });
    const users = [
      ...exactUsers,
      ...similarUsers.filter(
        (user) => !exactUsers.some((exact) => exact.id === user.id),
      ),
    ];

    const codes = users.map((user) => user.referenceId.toUpperCase());
    const seats = users.length
      ? await this.prisma.galaEventSeat.findMany({
          where: {
            eventId: event.id,
            registered: true,
            OR: [
              { userId: { in: users.map((user) => user.id) } },
              { actaCode: { in: codes } },
            ],
          },
          select: {
            id: true,
            tableNo: true,
            seatNo: true,
            userId: true,
            actaCode: true,
            name: true,
          },
        })
      : [];

    const exact = exactCode ?? codeTerm?.toLowerCase();
    const members = users
      .sort((a, b) => {
        const rank = (ref: string) =>
          ref.toLowerCase() === exact
            ? 0
            : exact && ref.toLowerCase().startsWith(exact)
              ? 1
              : 2;
        return (
          rank(a.referenceId) - rank(b.referenceId) ||
          a.referenceId.length - b.referenceId.length ||
          a.referenceId.localeCompare(b.referenceId)
        );
      })
      .slice(0, MEMBER_SEARCH_LIMIT)
      .map((user) => {
        const fields = memberSeatFields(user);
        const seat = pickMemberSeat(seats, user);
        const digits = (user.phoneNumber || '').replace(/\D/g, '');
        return {
          userId: user.id,
          fullName: fields.name,
          actaCode: fields.actaCode,
          company: fields.company,
          province: fields.province,
          photoUrl: resolveGalaPhotoUrl(fields.photoKey),
          phoneTail: digits.length >= 3 ? digits.slice(-3) : '',
          seat: seat
            ? { seatId: seat.id, tableNo: seat.tableNo, seatNo: seat.seatNo }
            : null,
        };
      });
    return { members };
  }

  /**
   * Gán thành viên vào ghế trống, điền thông tin từ tài khoản như khi thành viên
   * tự đặt chỗ, và cấp thiệp luôn.
   */
  async assignMember(
    slug: string,
    adminId: string,
    dto: AssignGalaMemberDto,
  ): Promise<{ guest: GalaAdminGuestDto }> {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const seatId = dto.seatId.trim().toUpperCase();

    try {
      await this.prisma.$transaction(async (tx) => {
        const seats = await this.lockSeats(tx, event.id, [seatId]);
        const seat = seats.get(seatId);
        if (!seat) {
          throw new NotFoundException('Không tìm thấy vị trí ghế này.');
        }
        if (seat.registered) {
          throw new ConflictException(
            `${seatLabel(seat)} vừa có khách giữ. Vui lòng chọn ghế khác.`,
          );
        }

        const user = await tx.actaUser.findFirst({
          where: { id: dto.userId },
          select: { ...MEMBER_SELECT, email: true },
        });
        if (!user) {
          throw new NotFoundException('Không tìm thấy thành viên này.');
        }
        const fields = memberSeatFields(user);

        // Mỗi người chỉ giữ một chỗ, cùng luật với tự đặt chỗ.
        const held = await this.galaEventService.findSeatHeldByMember(
          tx,
          event.id,
          user,
        );
        if (held) {
          throw new ConflictException(
            `${fields.name} đã có chỗ ở ${seatLabel(held)}. Muốn đổi thì mở khách này và chọn Đổi chỗ.`,
          );
        }

        const invitationSlug = buildInvitationSlug(
          fields.name,
          fields.actaCode,
          seatId,
        );
        // Ghế trống không được còn thiệp; nếu sót thì thiệp đó đã vô hiệu.
        await tx.galaInvitation.deleteMany({
          where: { eventId: event.id, seatId },
        });
        await tx.galaEventSeat.update({
          where: { id: seatId },
          data: {
            ...EMPTY_SEAT,
            registered: true,
            // Ghế đang giữ cho người đại diện: khách vào là khách mời của người đó.
            invitedBy: seat.heldFor,
            userId: user.id,
            name: fields.name,
            company: fields.company,
            phone: (user.phoneNumber || '').trim().slice(0, 30),
            email: (user.email || '').trim().slice(0, 160),
            actaCode: fields.actaCode,
            province: fields.province,
            photoKey: fields.photoKey,
            invitationSlug,
            registeredAt: new Date(),
          },
        });
        await tx.galaInvitation.create({
          data: {
            eventId: event.id,
            userId: user.id,
            seatId,
            code: fields.actaCode,
            fullName: fields.name,
            slug: invitationSlug,
            ticketCode: buildTicketCode(seatId),
            qrToken: generateQrToken(),
            rsvpStatus: 'attending',
            createdBy: GALA_ADMIN_ASSIGN_SOURCE,
          },
        });
      });
    } catch (err) {
      // Thành viên vừa tự đặt chỗ ở ghế khác đúng lúc đó (chỉ mục 1 người 1 ghế).
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'Thành viên này vừa có chỗ. Vui lòng tải lại sơ đồ.',
        );
      }
      throw err;
    }

    this.logger.log(
      `Super admin ${adminId} gán thành viên ${dto.userId} vào ${seatId} (${slug})`,
    );
    return this.checkInService.getAdminGuest(slug, seatId);
  }

  /**
   * Khóa độc quyền sơ đồ (chờ các giao dịch soát vé và cấp thiệp đang chạy xong),
   * rồi khóa từng ghế để không ghi đè lên khách vừa đặt đúng lúc đó.
   */
  private async lockSeats(
    tx: Prisma.TransactionClient,
    eventId: string,
    seatIds: string[],
  ): Promise<Map<string, SeatWithInvitation>> {
    await lockGalaSeatMap(tx, eventId, seatIds);
    const seats = await tx.galaEventSeat.findMany({
      where: { eventId, id: { in: seatIds } },
      include: { invitation: true },
    });
    return new Map(seats.map((seat) => [seat.id, seat]));
  }

  private getOccupiedSeat(
    seats: Map<string, SeatWithInvitation>,
    seatId: string,
    guestKey: string,
  ): SeatWithInvitation {
    const seat = seats.get(seatId);
    if (!seat?.registered) {
      throw new ConflictException(
        'Ghế này không còn khách. Vui lòng tải lại sơ đồ.',
      );
    }
    this.galaEventService.assertSameGuest(seat, guestKey);
    return seat;
  }
}
