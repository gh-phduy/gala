import {
  BadRequestException,
  Injectable,
  Logger,
} from '../../shims/nest-common';
import type { GalaEventTableRep } from '../../generated/prisma/client';
import { PrismaService } from '../../common/services/prisma.service';
import { resolveGalaPhotoUrl } from '../constants/gala-event.constants';
import { SaveGalaTableRepDto } from '../dto/admin-gala-table-rep.dto';
import { GalaEventService } from './gala-event.service';

/** Đại diện bàn cho Ban tổ chức: có SĐT và ghi chú, sơ đồ công khai không có hai trường này. */
export interface GalaAdminTableRepDto {
  tableNo: number;
  name: string;
  jobTitle: string;
  company: string;
  phone: string;
  note: string;
  /** Ghi chú bàn công khai. */
  label: string;
  seatId: string | null;
  userId: string | null;
  actaCode: string;
  photoUrl: string;
  updatedByName: string | null;
  updatedAt: Date;
}

function toAdmin(rep: GalaEventTableRep): GalaAdminTableRepDto {
  return {
    tableNo: rep.tableNo,
    name: rep.name,
    jobTitle: rep.jobTitle,
    company: rep.company,
    phone: rep.phone,
    note: rep.note,
    label: rep.label,
    seatId: rep.seatId,
    userId: rep.userId,
    actaCode: rep.actaCode,
    photoUrl: rep.photoUrl,
    updatedByName: rep.updatedByName,
    updatedAt: rep.updatedAt,
  };
}

/** Mỗi bàn tối đa một đại diện. Quyền Super admin kiểm ở controller. */
// Ghế giữ: ghế trống mang tên người đại diện (heldFor), có khách vào thì xóa.
@Injectable()
export class GalaTableRepService {
  private readonly logger = new Logger(GalaTableRepService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly galaEventService: GalaEventService,
  ) {}

  /**
   * Đặt đúng tập ghế giữ của bàn: ghế trống trong danh sách giữ cho `name`,
   * ghế trống khác của bàn thôi giữ. Ghế đã có khách bỏ qua.
   */
  private async holdSeats(
    eventId: string,
    tableNo: number,
    name: string,
    heldSeatIds: string,
  ): Promise<void> {
    const ids = heldSeatIds
      .split(',')
      .map((id) => id.trim().toUpperCase())
      .filter(Boolean);
    const holder = name.slice(0, 160);
    await this.prisma.$transaction([
      this.prisma.galaEventSeat.updateMany({
        where: {
          eventId,
          tableNo,
          registered: false,
          id: { notIn: ids.length ? ids : ['-'] },
        },
        data: { heldFor: '' },
      }),
      this.prisma.galaEventSeat.updateMany({
        where: { eventId, tableNo, registered: false, id: { in: ids } },
        data: { heldFor: holder },
      }),
    ]);
  }

  async listReps(slug: string): Promise<{ reps: GalaAdminTableRepDto[] }> {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const reps = await this.prisma.galaEventTableRep.findMany({
      where: { eventId: event.id },
      orderBy: { tableNo: 'asc' },
    });
    return { reps: reps.map(toAdmin) };
  }

  async saveRep(
    slug: string,
    admin: { id: string; fullName: string },
    dto: SaveGalaTableRepDto,
  ): Promise<{ rep: GalaAdminTableRepDto | null }> {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const tableLabel = `Bàn ${String(dto.tableNo).padStart(2, '0')}`;

    const tableSeats = await this.prisma.galaEventSeat.count({
      where: { eventId: event.id, tableNo: dto.tableNo },
    });
    if (tableSeats === 0) {
      throw new BadRequestException(`${tableLabel} không có trên sơ đồ.`);
    }

    const key = {
      eventId_tableNo: { eventId: event.id, tableNo: dto.tableNo },
    };

    if (!dto.name) {
      await this.prisma.$transaction([
        this.prisma.galaEventTableRep.deleteMany({
          where: { eventId: event.id, tableNo: dto.tableNo },
        }),
        // Không còn đại diện thì thôi giữ ghế của bàn.
        this.prisma.galaEventSeat.updateMany({
          where: { eventId: event.id, tableNo: dto.tableNo, registered: false },
          data: { heldFor: '' },
        }),
      ]);
      this.logger.log(
        `Super admin ${admin.id} xóa đại diện ${tableLabel} (${slug})`,
      );
      return { rep: null };
    }

    // Người đại diện: một khách đang có ghế (ở bàn này hay bàn khác), một
    // thành viên ACTA tìm theo mã VN, hoặc gõ tay. Một người đại diện được nhiều bàn.
    let seatId: string | null = null;
    let userId: string | null = null;
    let actaCode = (dto.actaCode ?? '').toUpperCase();
    let photoUrl = '';
    let phoneFallback = '';

    if (dto.seatId) {
      const seat = await this.prisma.galaEventSeat.findFirst({
        where: { eventId: event.id, id: dto.seatId.toUpperCase() },
        select: {
          id: true,
          tableNo: true,
          registered: true,
          userId: true,
          actaCode: true,
          photoKey: true,
          phone: true,
        },
      });
      if (!seat || !seat.registered) {
        throw new BadRequestException(
          'Khách đã chọn không còn giữ ghế. Vui lòng tải lại sơ đồ rồi chọn lại.',
        );
      }
      // Chỉ gắn ghế khi đại diện ngồi tại chính bàn này.
      if (seat.tableNo === dto.tableNo) seatId = seat.id;
      userId = seat.userId;
      actaCode = actaCode || seat.actaCode.toUpperCase();
      photoUrl = resolveGalaPhotoUrl(seat.photoKey);
      phoneFallback = seat.phone;
    }

    const memberId = dto.userId ?? userId;
    if (memberId) {
      const member = await this.prisma.actaUser.findUnique({
        where: { id: memberId },
        select: {
          id: true,
          referenceId: true,
          avatarUrl: true,
          phoneNumber: true,
        },
      });
      if (!member && dto.userId) {
        throw new BadRequestException(
          'Không tìm thấy thành viên này. Vui lòng tìm lại theo mã VN.',
        );
      }
      if (member) {
        userId = member.id;
        actaCode = actaCode || member.referenceId.toUpperCase();
        photoUrl = photoUrl || member.avatarUrl || '';
        phoneFallback = phoneFallback || member.phoneNumber || '';
      }
    }

    const data = {
      name: dto.name,
      jobTitle: dto.jobTitle ?? '',
      company: dto.company ?? '',
      phone: dto.phone || phoneFallback.slice(0, 30),
      note: dto.note ?? '',
      label: dto.label ?? '',
      seatId,
      userId,
      actaCode: actaCode.slice(0, 30),
      photoUrl: photoUrl.slice(0, 500),
      updatedByName: admin.fullName.slice(0, 120) || null,
    };
    const rep = await this.prisma.galaEventTableRep.upsert({
      where: key,
      create: { eventId: event.id, tableNo: dto.tableNo, ...data },
      update: data,
    });
    if (dto.heldSeatIds !== undefined) {
      await this.holdSeats(event.id, dto.tableNo, dto.name, dto.heldSeatIds);
    } else {
      // Đổi tên đại diện: ghế đang giữ theo tên mới.
      await this.prisma.galaEventSeat.updateMany({
        where: {
          eventId: event.id,
          tableNo: dto.tableNo,
          registered: false,
          heldFor: { not: '' },
        },
        data: { heldFor: dto.name.slice(0, 160) },
      });
    }
    this.logger.log(
      `Super admin ${admin.id} lưu đại diện ${tableLabel} (${slug})`,
    );
    return { rep: toAdmin(rep) };
  }
}
