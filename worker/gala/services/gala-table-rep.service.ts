import {
  BadRequestException,
  Injectable,
  Logger,
} from '../../shims/nest-common';
import type { GalaEventTableRep } from '../../generated/prisma/client';
import { PrismaService } from '../../common/services/prisma.service';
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
  seatId: string | null;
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
    seatId: rep.seatId,
    updatedByName: rep.updatedByName,
    updatedAt: rep.updatedAt,
  };
}

/** Mỗi bàn tối đa một đại diện. Quyền Super admin kiểm ở controller. */
@Injectable()
export class GalaTableRepService {
  private readonly logger = new Logger(GalaTableRepService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly galaEventService: GalaEventService,
  ) {}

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
      await this.prisma.galaEventTableRep.deleteMany({
        where: { eventId: event.id, tableNo: dto.tableNo },
      });
      this.logger.log(
        `Super admin ${admin.id} xóa đại diện ${tableLabel} (${slug})`,
      );
      return { rep: null };
    }

    let seatId: string | null = null;
    if (dto.seatId) {
      const seat = await this.prisma.galaEventSeat.findFirst({
        where: { eventId: event.id, id: dto.seatId.toUpperCase() },
        select: { id: true, tableNo: true, registered: true },
      });
      if (!seat || seat.tableNo !== dto.tableNo) {
        throw new BadRequestException(`Ghế đã chọn không thuộc ${tableLabel}.`);
      }
      if (!seat.registered) {
        throw new BadRequestException(
          'Ghế đã chọn đang trống. Vui lòng tải lại sơ đồ rồi chọn lại.',
        );
      }
      seatId = seat.id;
    }

    const data = {
      name: dto.name,
      jobTitle: dto.jobTitle ?? '',
      company: dto.company ?? '',
      phone: dto.phone ?? '',
      note: dto.note ?? '',
      seatId,
      updatedByName: admin.fullName.slice(0, 120) || null,
    };
    const rep = await this.prisma.galaEventTableRep.upsert({
      where: key,
      create: { eventId: event.id, tableNo: dto.tableNo, ...data },
      update: data,
    });
    this.logger.log(
      `Super admin ${admin.id} lưu đại diện ${tableLabel} (${slug})`,
    );
    return { rep: toAdmin(rep) };
  }
}
