import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '../../shims/nest-common';
import {
  GalaEvent,
  GalaEventSeat,
  GalaInvitation,
  Prisma,
} from '../../generated/prisma/client';
import { PrismaService } from '../../common/services/prisma.service';
import {
  buildGalaGuestKey,
  buildInvitationSlug,
  buildTicketCode,
  GALA_DEFAULT_SLUG,
  GALA_INVITATION_DISABLED_CODE,
  GALA_PROVINCES_34,
  generateQrToken,
  resolveGalaPhotoUrl,
} from '../constants/gala-event.constants';
import {
  GalaMemberIdentity,
  isSameGalaName,
  isSameGalaPhone,
  pickMemberSeat,
} from '../gala-member.util';
import { holdGalaSeatMap } from '../gala-seat-map-lock.util';
import { ConfirmGalaSeatDto } from '../dto/gala-event.dto';
import { GalaPublicTableRepDto, toPublicTableRep } from '../gala-table-rep.util';

export interface GalaLayoutSeatDto {
  id: string;
  no: number;
  tableNo: number;
  registered: boolean;
  checkedIn: boolean;
  checkedInAt: Date | null;
  name: string;
  company: string;
  jobTitle: string;
  /** "Khách mời của …"; Ban tổ chức chọn hiện công khai. */
  invitedBy: string;
  /** Ghế trống đang giữ cho người đại diện này. */
  heldFor: string;
  actaCode: string;
  province: string;
  photoKey: string;
  photoUrl: string;
}

export interface GalaLayoutTableDto {
  no: number;
  seats: GalaLayoutSeatDto[];
  /** Đại diện bàn do Ban tổ chức điền; chưa có thì null. */
  rep: GalaPublicTableRepDto | null;
}

export interface GalaLayoutStallDto {
  id: string;
  code: string;
  side: string;
  position: number;
  registered: boolean;
  company: string;
  contactName: string;
  website: string;
  description: string;
  images: Array<{ id: string; key: string; url: string }>;
}

export interface GalaStatsDto {
  totalSeats: number;
  taken: number;
  free: number;
  checkedIn: number;
  totalTables: number;
  fullTables: number;
  percent: number;
  totalStalls: number;
  registeredStalls: number;
  freeStalls: number;
}

export interface GalaInvitationViewDto {
  id: string;
  slug: string;
  ticketCode: string;
  qrToken: string;
  fullName: string;
  gender: string | null;
  actaCode: string;
  phoneNumber: string;
  rsvpStatus: string;
  openedAt: Date | null;
  openCount: number;
  createdAt: Date;
  seat: {
    id: string;
    tableNo: number;
    seatNo: number;
    photoUrl: string;
    province: string;
  } | null;
  event: {
    slug: string;
    title: string;
    community: string;
    theme: string;
    startsAt: Date;
    endsAt: Date;
    venue: string;
    venueShort: string;
    address: string;
    invitationEnabled: boolean;
  };
}

const SEAT_PUBLIC_SELECT = {
  id: true,
  tableNo: true,
  seatNo: true,
  registered: true,
  userId: true,
  name: true,
  company: true,
  jobTitle: true,
  invitedBy: true,
  heldFor: true,
  phone: true,
  actaCode: true,
  province: true,
  photoKey: true,
  invitationSlug: true,
  registeredAt: true,
  checkedInAt: true,
} satisfies Prisma.GalaEventSeatSelect;

export type SeatPublicRow = Prisma.GalaEventSeatGetPayload<{
  select: typeof SEAT_PUBLIC_SELECT;
}>;

/**
 * Giới tính của tài khoản chỉ dùng cho thiệp mang đúng tên tài khoản. Thiệp của
 * người đi cùng đặt chung mã VN thì để trống để thiệp ghi "Ông/Bà".
 */
function genderForInvitation(
  account: { fullName: string; gender: string | null } | null,
  invitationName: string,
): string | null {
  return account && isSameGalaName(account.fullName, invitationName)
    ? account.gender
    : null;
}

/** Vi phạm chỉ mục duy nhất, từ Prisma (P2002) hay từ câu SQL thô (P2010). */
function isUniqueViolation(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError)) return false;
  return (
    err.code === 'P2002' ||
    (err.code === 'P2010' &&
      (err.meta as { code?: string } | undefined)?.code === '23505')
  );
}

@Injectable()
export class GalaEventService {
  private readonly logger = new Logger(GalaEventService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Super admin bật/tắt thư mời. Không đụng tới ghế và vé đã cấp. */
  async setInvitationEnabled(
    slug: string,
    adminId: string,
    enabled: boolean,
  ): Promise<{ invitationEnabled: boolean }> {
    const event = await this.findEventOrThrow(slug);
    const updated = await this.prisma.galaEvent.update({
      where: { id: event.id },
      data: { invitationEnabled: enabled },
      select: { invitationEnabled: true },
    });
    this.logger.log(
      `Super admin ${adminId} ${enabled ? 'bật' : 'tắt'} thư mời (${slug})`,
    );
    return updated;
  }

  /** Đang tắt thư thì không ghi nhận lượt mở thư. */
  private assertInvitationOpen(event: GalaEvent): void {
    if (!event.invitationEnabled) {
      throw new ForbiddenException({
        message:
          'Thư mời đang tạm đóng. Chỗ ngồi của Quý vị vẫn được giữ nguyên.',
        code: GALA_INVITATION_DISABLED_CODE,
      });
    }
  }

  private toEventSummary(event: GalaEvent) {
    return {
      slug: event.slug,
      title: event.title,
      community: event.community,
      theme: event.theme,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      venue: event.venue,
      venueShort: event.venueShort,
      address: event.address,
      invitationEnabled: event.invitationEnabled,
    };
  }

  toInvitationView(
    invitation: GalaInvitation,
    seat:
      | (Pick<
          GalaEventSeat,
          'id' | 'tableNo' | 'seatNo' | 'photoKey' | 'province'
        > & {
          phone?: string;
        })
      | null,
    event: GalaEvent,
    includePhone: boolean = false,
    gender: string | null = null,
  ): GalaInvitationViewDto {
    return {
      id: invitation.id,
      slug: invitation.slug,
      ticketCode: invitation.ticketCode,
      qrToken: invitation.qrToken,
      fullName: invitation.fullName,
      gender,
      actaCode: invitation.code,
      phoneNumber: includePhone ? seat?.phone || '' : '',
      rsvpStatus: invitation.rsvpStatus,
      openedAt: invitation.openedAt,
      openCount: invitation.openCount,
      createdAt: invitation.createdAt,
      seat: seat
        ? {
            id: seat.id,
            tableNo: seat.tableNo,
            seatNo: seat.seatNo,
            photoUrl: resolveGalaPhotoUrl(seat.photoKey),
            province: seat.province,
          }
        : null,
      event: this.toEventSummary(event),
    };
  }

  private computeStats(
    tables: GalaLayoutTableDto[],
    stalls: GalaLayoutStallDto[],
  ): GalaStatsDto {
    let totalSeats = 0;
    let taken = 0;
    let checkedIn = 0;
    let fullTables = 0;
    for (const t of tables) {
      const len = t.seats.length;
      const c = t.seats.filter((s) => s.registered).length;
      const ci = t.seats.filter((s) => s.registered && s.checkedIn).length;
      totalSeats += len;
      taken += c;
      checkedIn += ci;
      if (len > 0 && c === len) fullTables += 1;
    }
    const totalStalls = stalls.length;
    const registeredStalls = stalls.filter((s) => s.registered).length;
    return {
      totalSeats,
      taken,
      free: totalSeats - taken,
      checkedIn,
      totalTables: tables.length,
      fullTables,
      percent: totalSeats > 0 ? Math.round((taken / totalSeats) * 100) : 0,
      totalStalls,
      registeredStalls,
      freeStalls: totalStalls - registeredStalls,
    };
  }

  async findEventOrThrow(slug: string): Promise<GalaEvent> {
    const event = await this.prisma.galaEvent.findFirst({
      where: { slug: slug.trim(), isActive: true },
    });
    if (!event) {
      throw new NotFoundException(
        'Sự kiện Gala không tồn tại hoặc đã kết thúc.',
      );
    }
    return event;
  }

  /** Ghế đã có khách thuộc về thành viên, theo `pickMemberSeat`. */
  async findMemberSeat(
    db: Prisma.TransactionClient,
    eventId: string,
    member: GalaMemberIdentity,
  ): Promise<SeatPublicRow | null> {
    const code = member.referenceId.trim();
    const seats = await db.galaEventSeat.findMany({
      where: {
        eventId,
        registered: true,
        OR: [
          { userId: member.id },
          // Mã trên ghế viết hoa, referenceId của tài khoản phần lớn thì không.
          ...(code
            ? [{ actaCode: { equals: code, mode: 'insensitive' as const } }]
            : []),
        ],
      },
      select: SEAT_PUBLIC_SELECT,
    });
    return pickMemberSeat(seats, member);
  }

  /**
   * Chỗ thành viên đang giữ, để không giữ thêm chỗ thứ hai: ghế của tài khoản,
   * hoặc chỗ khách ngoài ACTA đã giữ bằng chính SĐT của tài khoản (lúc đó tài
   * khoản chưa đăng nhập được nên đặt như khách ngoài).
   */
  async findSeatHeldByMember(
    db: Prisma.TransactionClient,
    eventId: string,
    member: GalaMemberIdentity & { phoneNumber: string | null },
  ): Promise<Pick<GalaEventSeat, 'id' | 'tableNo' | 'seatNo'> | null> {
    const own = await this.findMemberSeat(db, eventId, member);
    if (own || !member.phoneNumber) return own;
    const guestSeats = await db.galaEventSeat.findMany({
      where: { eventId, registered: true, userId: null, phone: { not: '' } },
      select: { id: true, tableNo: true, seatNo: true, phone: true },
      orderBy: { id: 'asc' },
    });
    return (
      guestSeats.find((seat) =>
        isSameGalaPhone(seat.phone, member.phoneNumber),
      ) ?? null
    );
  }

  async ensureInvitationForSeat(
    tx: Prisma.TransactionClient,
    event: GalaEvent,
    seat: SeatPublicRow,
    userId?: string | null,
  ): Promise<GalaInvitation> {
    const existing = await tx.galaInvitation.findFirst({
      where: { eventId: event.id, seatId: seat.id },
    });
    if (existing) {
      if (userId && !existing.userId) {
        return tx.galaInvitation.update({
          where: { id: existing.id },
          data: { userId },
        });
      }
      return existing;
    }

    const slug =
      seat.invitationSlug ||
      buildInvitationSlug(seat.name, seat.actaCode, seat.id);
    const ticketCode = buildTicketCode(seat.id);
    const qrToken = generateQrToken();

    // Trang sơ đồ và bàn soát vé có thể cùng cấp thiệp cho một ghế. Bỏ qua khi
    // đã có (ON CONFLICT DO NOTHING) để giao dịch còn lại không bị hủy giữa chừng.
    await tx.galaInvitation.createMany({
      skipDuplicates: true,
      data: {
        eventId: event.id,
        userId: userId ?? seat.userId ?? null,
        seatId: seat.id,
        code: seat.actaCode || '',
        fullName: seat.name || 'Quý Khách Mời',
        slug,
        ticketCode,
        qrToken,
        rsvpStatus: 'attending',
        createdBy: userId ? 'self_booking' : 'seed_sync',
      },
    });
    const created = await tx.galaInvitation.findFirst({
      where: { eventId: event.id, seatId: seat.id },
    });
    if (!created) {
      throw new ConflictException('Chưa cấp được thiệp. Vui lòng thử lại.');
    }

    if (!seat.invitationSlug) {
      await tx.galaEventSeat.update({
        where: { id: seat.id },
        data: { invitationSlug: created.slug },
      });
    }

    return created;
  }

  /** Ghế đã sang người khác so với lúc người thao tác xem thì dừng lại. */
  assertSameGuest(
    seat: Parameters<typeof buildGalaGuestKey>[0],
    guestKey?: string,
  ): void {
    if (guestKey && buildGalaGuestKey(seat) !== guestKey) {
      throw new ConflictException(
        'Khách ở ghế này vừa thay đổi. Vui lòng mở lại để xem thông tin mới.',
      );
    }
  }

  /**
   * Ghế và thiệp của người dùng, cấp thiệp nếu chưa có. Phải đọc lại ghế sau khi
   * giữ sơ đồ: cấp thiệp cho ghế vừa bị xóa sẽ khiến không ai đặt lại được ghế đó.
   */
  private async issueUserInvitation(
    event: GalaEvent,
    user: GalaMemberIdentity,
  ): Promise<{ seat: SeatPublicRow; invitation: GalaInvitation } | null> {
    const findSeat = (db: Prisma.TransactionClient) =>
      this.findMemberSeat(db, event.id, user);

    // Đa số người xem chưa có ghế, và trang sơ đồ tải lại mỗi 15 giây: chỉ mở
    // giao dịch giữ khóa khi thật sự phải cấp hoặc gắn thiệp.
    const current = await findSeat(this.prisma);
    if (!current) return null;
    const issued = await this.prisma.galaInvitation.findFirst({
      where: { eventId: event.id, seatId: current.id },
    });
    if (issued?.userId) return { seat: current, invitation: issued };

    return this.prisma.$transaction(async (tx) => {
      await holdGalaSeatMap(tx, event.id);
      const seat = await findSeat(tx);
      if (!seat) return null;
      const invitation = await this.ensureInvitationForSeat(
        tx,
        event,
        seat,
        user.id,
      );
      return { seat, invitation };
    });
  }

  async getActivePopup(userId?: string) {
    const event = await this.prisma.galaEvent.findFirst({
      where: { isActive: true, popupEnabled: true },
      orderBy: { startsAt: 'asc' },
    });

    if (!event) {
      return { enabled: false, event: null };
    }

    const [totalSeats, takenSeats] = await Promise.all([
      this.prisma.galaEventSeat.count({ where: { eventId: event.id } }),
      this.prisma.galaEventSeat.count({
        where: { eventId: event.id, registered: true },
      }),
    ]);

    let mySeat: { id: string; tableNo: number; seatNo: number } | null = null;
    let myInvitationSlug: string | null = null;

    if (userId) {
      const user = await this.prisma.actaUser.findUnique({
        where: { id: userId },
        select: { id: true, referenceId: true, fullName: true },
      });
      if (user) {
        const seat = await this.findMemberSeat(this.prisma, event.id, user);
        if (seat) {
          mySeat = { id: seat.id, tableNo: seat.tableNo, seatNo: seat.seatNo };
          myInvitationSlug = seat.invitationSlug ?? null;
        }
      }
    }

    return {
      enabled: true,
      event: this.toEventSummary(event),
      popupConfig: event.popupConfig ?? {
        ctaLabel: 'Chọn chỗ ngồi & Nhận Thiệp Mời',
        ctaPath: `/${event.slug || GALA_DEFAULT_SLUG}`,
        cooldownHours: 12,
      },
      stats: {
        totalSeats,
        taken: takenSeats,
        free: Math.max(0, totalSeats - takenSeats),
      },
      mySeat,
      myInvitationSlug,
    };
  }

  async getLayout(slug: string, userId?: string) {
    const event = await this.findEventOrThrow(slug);

    const [seats, stalls, tableReps] = await Promise.all([
      this.prisma.galaEventSeat.findMany({
        where: { eventId: event.id },
        orderBy: [{ tableNo: 'asc' }, { seatNo: 'asc' }],
        select: SEAT_PUBLIC_SELECT,
      }),
      this.prisma.galaEventStall.findMany({
        where: { eventId: event.id },
        include: {
          images: {
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            select: { id: true, key: true },
          },
        },
      }),
      this.prisma.galaEventTableRep.findMany({
        where: { eventId: event.id },
        select: {
          tableNo: true,
          name: true,
          jobTitle: true,
          company: true,
          seatId: true,
          userId: true,
          actaCode: true,
          photoUrl: true,
          label: true,
        },
      }),
    ]);

    const seatUserIds = new Map(seats.map((s) => [s.id, s.userId]));
    const tableMap = new Map<number, GalaLayoutSeatDto[]>();
    for (const s of seats) {
      const list = tableMap.get(s.tableNo) ?? [];
      list.push({
        id: s.id,
        no: s.seatNo,
        tableNo: s.tableNo,
        registered: s.registered,
        checkedIn: Boolean(s.checkedInAt),
        checkedInAt: s.checkedInAt ?? null,
        name: s.name,
        company: s.company,
        jobTitle: s.jobTitle,
        invitedBy: s.invitedBy,
        heldFor: s.registered ? '' : s.heldFor,
        actaCode: s.actaCode,
        province: s.province,
        photoKey: s.photoKey,
        photoUrl: resolveGalaPhotoUrl(s.photoKey),
      });
      tableMap.set(s.tableNo, list);
    }

    const tables: GalaLayoutTableDto[] = Array.from(tableMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([no, tableSeats]) => {
        const rep = tableReps.find((r) => r.tableNo === no);
        const seatUsers = tableSeats.map((seat) => ({
          ...seat,
          userId: seatUserIds.get(seat.id) ?? null,
        }));
        return {
          no,
          seats: tableSeats,
          rep: rep ? toPublicTableRep(rep, seatUsers) : null,
        };
      });

    const sortedStalls: GalaLayoutStallDto[] = stalls
      .slice()
      .sort((a, b) => {
        if (a.side !== b.side) return a.side === 'left' ? -1 : 1;
        return a.position - b.position;
      })
      .map((st) => ({
        id: st.id,
        code: st.code,
        side: st.side,
        position: st.position,
        registered: st.registered,
        // Super admin có thể thêm gian chưa có tên doanh nghiệp.
        company: st.company || st.contactName || `Gian ${st.code}`,
        contactName: st.contactName,
        website: st.website,
        description: st.description,
        images: st.images.map((im) => ({
          id: im.id,
          key: im.key,
          url: resolveGalaPhotoUrl(im.key),
        })),
      }));

    let currentGuest: {
      id: string;
      fullName: string;
      referenceId: string;
      phoneNumber: string;
      avatarUrl: string;
      province: string;
    } | null = null;
    let myInvitation: GalaInvitationViewDto | null = null;

    if (userId) {
      const user = await this.prisma.actaUser.findUnique({
        where: { id: userId },
        select: {
          id: true,
          fullName: true,
          gender: true,
          referenceId: true,
          phoneNumber: true,
          avatarUrl: true,
          province: true,
        },
      });

      if (user) {
        currentGuest = {
          id: user.id,
          fullName: user.fullName,
          referenceId: user.referenceId,
          phoneNumber: user.phoneNumber || '',
          avatarUrl: user.avatarUrl || '',
          province: user.province || '',
        };

        const issued = await this.issueUserInvitation(event, user);
        if (issued) {
          myInvitation = this.toInvitationView(
            issued.invitation,
            {
              ...issued.seat,
              phone: issued.seat.phone || user.phoneNumber || '',
            },
            event,
            true,
            genderForInvitation(user, issued.invitation.fullName),
          );
        }
      }
    }

    return {
      event: this.toEventSummary(event),
      tables,
      stalls: sortedStalls,
      stats: this.computeStats(tables, sortedStalls),
      provinces: GALA_PROVINCES_34,
      currentGuest,
      myInvitation,
    };
  }

  async getMyInvitation(
    slug: string,
    userId: string,
  ): Promise<GalaInvitationViewDto | null> {
    const event = await this.findEventOrThrow(slug);
    const user = await this.prisma.actaUser.findUnique({
      where: { id: userId },
      select: {
        id: true,
        referenceId: true,
        fullName: true,
        phoneNumber: true,
        gender: true,
      },
    });
    if (!user) return null;

    const issued = await this.issueUserInvitation(event, user);
    if (!issued) return null;

    return this.toInvitationView(
      issued.invitation,
      { ...issued.seat, phone: issued.seat.phone || user.phoneNumber || '' },
      event,
      true,
      genderForInvitation(user, issued.invitation.fullName),
    );
  }

  async confirmSeat(
    slug: string,
    userId: string,
    dto: ConfirmGalaSeatDto,
  ): Promise<GalaInvitationViewDto> {
    const event = await this.findEventOrThrow(slug);
    const normalizedSeatId = dto.seatId.trim().toUpperCase();

    const claim = this.prisma.$transaction(async (tx) => {
      const user = await tx.actaUser.findUnique({
        where: { id: userId },
        select: {
          id: true,
          fullName: true,
          gender: true,
          phoneNumber: true,
          email: true,
          referenceId: true,
          avatarUrl: true,
          province: true,
        },
      });
      if (!user) {
        throw new NotFoundException('Không tìm thấy tài khoản người dùng.');
      }

      // Chốt cứng 1 người = 1 ghế, cùng luật với Super admin gán chỗ.
      const existingSeat = await this.findSeatHeldByMember(tx, event.id, user);
      if (existingSeat) {
        throw new ConflictException(
          `Bạn đã xác nhận Bàn ${String(existingSeat.tableNo).padStart(2, '0')} · Ghế ${existingSeat.seatNo} rồi. Vị trí đã được chốt cứng.`,
        );
      }

      const fullName = (user.fullName || 'Khách mời ACTA').trim().slice(0, 120);
      const actaCode = (user.referenceId || '')
        .trim()
        .toUpperCase()
        .slice(0, 30);
      const photoKey = (user.avatarUrl || '').trim().slice(0, 500);
      const province = (user.province || '').trim().slice(0, 80);
      const invitationSlug = buildInvitationSlug(
        fullName,
        actaCode,
        normalizedSeatId,
      );

      // Atomic conditional update: chống race condition khi nhiều người bấm cùng 1 ghế
      const updatedRows = await tx.$queryRaw<Array<{ id: string }>>`
        UPDATE gala."gala_event_seats"
        SET
          "registered" = true,
          "userId" = ${user.id},
          "name" = ${fullName},
          "phone" = ${(user.phoneNumber || '').slice(0, 30)},
          "email" = ${(user.email || '').slice(0, 160)},
          "actaCode" = ${actaCode},
          "province" = ${province},
          "photoKey" = ${photoKey},
          "invitationSlug" = ${invitationSlug},
          "registeredAt" = NOW(),
          "updatedAt" = NOW()
        WHERE "id" = ${normalizedSeatId}
          AND "eventId" = ${event.id}
          AND "registered" = false
        RETURNING "id"
      `;

      if (updatedRows.length === 0) {
        const exists = await tx.galaEventSeat.findFirst({
          where: { id: normalizedSeatId, eventId: event.id },
          select: { id: true },
        });
        if (exists) {
          throw new ConflictException(
            'Ghế này vừa có khách khác đăng ký. Vui lòng chọn ghế còn trống.',
          );
        }
        throw new NotFoundException('Không tìm thấy vị trí ghế này.');
      }

      const claimedSeat = await tx.galaEventSeat.findUniqueOrThrow({
        where: { id: normalizedSeatId },
        select: SEAT_PUBLIC_SELECT,
      });

      const invitation = await tx.galaInvitation.create({
        data: {
          eventId: event.id,
          userId: user.id,
          seatId: claimedSeat.id,
          code: actaCode,
          fullName,
          slug: invitationSlug,
          ticketCode: buildTicketCode(claimedSeat.id),
          qrToken: generateQrToken(),
          rsvpStatus: 'attending',
          createdBy: 'self_booking',
        },
      });

      return this.toInvitationView(
        invitation,
        { ...claimedSeat, phone: claimedSeat.phone || user.phoneNumber || '' },
        event,
        true,
        user.gender ?? null,
      );
    });
    try {
      return await claim;
    } catch (err) {
      // Cùng người bấm giữ hai ghế cùng lúc: chỉ mục 1 tài khoản 1 ghế chặn lại.
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          'Bạn vừa giữ một chỗ khác. Vui lòng tải lại trang để xem thiệp của mình.',
        );
      }
      throw err;
    }
  }

  async getPublicInvitation(
    slug: string,
    invitationSlug: string,
  ): Promise<GalaInvitationViewDto> {
    // Vẫn trả khi đang tắt thư: khách ngoài ACTA xem lại chỗ của mình qua đây, và
    // tên, bàn, ghế vốn đã hiện trên sơ đồ. Web đọc `event.invitationEnabled`
    // để không mở thư.
    const event = await this.findEventOrThrow(slug);
    const invitation = await this.prisma.galaInvitation.findFirst({
      where: { eventId: event.id, slug: invitationSlug.trim() },
      include: {
        seat: {
          select: {
            id: true,
            tableNo: true,
            seatNo: true,
            photoKey: true,
            province: true,
          },
        },
      },
    });
    if (!invitation) {
      throw new NotFoundException('Không tìm thấy thiệp mời.');
    }

    const account = invitation.userId
      ? await this.prisma.actaUser.findUnique({
          where: { id: invitation.userId },
          select: { fullName: true, gender: true },
        })
      : invitation.code
        ? await this.prisma.actaUser.findFirst({
            where: {
              referenceId: { equals: invitation.code, mode: 'insensitive' },
            },
            select: { fullName: true, gender: true },
          })
        : null;
    const gender = genderForInvitation(account, invitation.fullName);

    return this.toInvitationView(
      invitation,
      invitation.seat,
      event,
      false,
      gender,
    );
  }

  async recordInvitationOpen(slug: string, invitationSlug: string) {
    const event = await this.findEventOrThrow(slug);
    this.assertInvitationOpen(event);
    const existing = await this.prisma.galaInvitation.findFirst({
      where: { eventId: event.id, slug: invitationSlug.trim() },
      select: { id: true, openedAt: true },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy thiệp mời.');
    }
    const updated = await this.prisma.galaInvitation.update({
      where: { id: existing.id },
      data: {
        openedAt: existing.openedAt ?? new Date(),
        openCount: { increment: 1 },
      },
      select: { openedAt: true, openCount: true },
    });
    return { ok: true, ...updated };
  }

  /**
   * SĐT in trên thiệp của từng ghế: SĐT lưu trên ghế, nếu trống thì SĐT của tài
   * khoản gắn với ghế (theo userId, rồi tới mã ACTA). Tra cứu, danh sách và xác
   * nhận đều dùng hàm này để luôn khớp số khách cầm trên tay; luật 1 SĐT giữ
   * 1 chỗ của khách ngoài ACTA cũng vậy.
   */
  async resolveTicketPhones(
    db: Pick<Prisma.TransactionClient, 'actaUser'>,
    seats: Array<Pick<GalaEventSeat, 'id' | 'phone' | 'userId' | 'actaCode'>>,
  ): Promise<Map<string, string>> {
    const unresolved = seats.filter((seat) => !seat.phone);
    const userIds = unresolved.flatMap((seat) =>
      seat.userId ? [seat.userId] : [],
    );
    const codes = unresolved.flatMap((seat) =>
      seat.actaCode ? [seat.actaCode] : [],
    );

    const users =
      userIds.length > 0 || codes.length > 0
        ? await db.actaUser.findMany({
            where: {
              OR: [
                { id: { in: userIds } },
                // Mã trên ghế viết hoa, referenceId của tài khoản phần lớn thì không.
                { referenceId: { in: codes, mode: 'insensitive' } },
              ],
            },
            select: { id: true, referenceId: true, phoneNumber: true },
          })
        : [];
    const phoneById = new Map(users.map((u) => [u.id, u.phoneNumber || '']));
    const phoneByCode = new Map(
      users.map((u) => [u.referenceId.toUpperCase(), u.phoneNumber || '']),
    );

    return new Map(
      seats.map((seat) => [
        seat.id,
        seat.phone ||
          (seat.userId && phoneById.get(seat.userId)) ||
          (seat.actaCode && phoneByCode.get(seat.actaCode.toUpperCase())) ||
          '',
      ]),
    );
  }
}
