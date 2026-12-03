import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '../../shims/nest-common';
import type { GalaEventStall } from '../../generated/prisma/client';
import { PrismaService } from '../../common/services/prisma.service';
import { resolveGalaPhotoUrl } from '../constants/gala-event.constants';
import {
  ChangeGalaStallDto,
  ReleaseGalaStallDto,
} from '../dto/admin-gala-stall.dto';
import { GalaEventService } from './gala-event.service';

export interface GalaAdminStallDto {
  stallId: string;
  code: string;
  side: string;
  position: number;
  registered: boolean;
  company: string;
  contactName: string;
  /** Liên hệ chỉ dành cho Ban tổ chức; sơ đồ công khai không có hai trường này. */
  phone: string;
  email: string;
  website: string;
  description: string;
  registeredAt: Date | null;
  images: Array<{ id: string; url: string }>;
}

const STALL_CHANGED_MESSAGE =
  'Gian này vừa thay đổi. Vui lòng tải lại danh sách gian hàng.';

/** Phần thuộc về doanh nghiệp: đi theo doanh nghiệp khi đổi gian. Mã, dãy, vị trí đứng yên. */
function ownerOf(stall: GalaEventStall) {
  return {
    registered: stall.registered,
    userId: stall.userId,
    company: stall.company,
    contactName: stall.contactName,
    phone: stall.phone,
    email: stall.email,
    website: stall.website,
    description: stall.description,
    registeredAt: stall.registeredAt,
  };
}

/** Ban tổ chức xem gian hàng kèm liên hệ; Super admin đổi gian, xóa đăng ký. Quyền kiểm ở controller. */
@Injectable()
export class GalaStallAdminService {
  private readonly logger = new Logger(GalaStallAdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly galaEventService: GalaEventService,
  ) {}

  async listStalls(slug: string): Promise<{ stalls: GalaAdminStallDto[] }> {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const stalls = await this.prisma.galaEventStall.findMany({
      where: { eventId: event.id },
      include: {
        images: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: { id: true, key: true },
        },
      },
      orderBy: [{ side: 'asc' }, { position: 'asc' }],
    });
    return {
      stalls: stalls.map((stall) => ({
        stallId: stall.id,
        code: stall.code,
        side: stall.side,
        position: stall.position,
        registered: stall.registered,
        company: stall.company,
        contactName: stall.contactName,
        phone: stall.phone,
        email: stall.email,
        website: stall.website,
        description: stall.description,
        registeredAt: stall.registeredAt,
        images: stall.images.map(({ id, key }) => ({
          id,
          url: resolveGalaPhotoUrl(key),
        })),
      })),
    };
  }

  /**
   * Chuyển doanh nghiệp ở `stallId` sang `toStallId`; gian đích có doanh nghiệp
   * thì hai bên hoán đổi. Liên hệ, tài khoản gắn kèm và ảnh đi theo doanh nghiệp.
   */
  async changeStall(
    slug: string,
    adminId: string,
    dto: ChangeGalaStallDto,
  ): Promise<{ stallId: string; toStallId: string; swapped: boolean }> {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const fromId = dto.stallId.trim().toUpperCase();
    const toId = dto.toStallId.trim().toUpperCase();
    if (fromId === toId) {
      throw new BadRequestException('Vui lòng chọn một gian khác.');
    }

    const swapped = await this.prisma.$transaction(async (tx) => {
      // Khóa hai dòng theo thứ tự cố định để hai lần đổi chéo không chờ nhau mãi.
      // Đăng ký mới và xóa đăng ký ghi có điều kiện trên cùng dòng nên phải đợi
      // lần đổi này xong rồi mới xét lại.
      await tx.$queryRaw`
        SELECT "id" FROM gala."gala_event_stalls"
        WHERE "eventId" = ${event.id} AND "id" IN (${fromId}, ${toId})
        ORDER BY "id" FOR UPDATE`;
      const stalls = await tx.galaEventStall.findMany({
        where: { eventId: event.id, id: { in: [fromId, toId] } },
        include: { images: { select: { id: true } } },
      });
      const from = stalls.find((stall) => stall.id === fromId);
      const to = stalls.find((stall) => stall.id === toId);
      if (!from || !to) {
        throw new BadRequestException('Không tìm thấy gian hàng.');
      }
      if (!from.registered || from.company !== dto.company) {
        throw new ConflictException(STALL_CHANGED_MESSAGE);
      }
      // Admin chọn gian đích lúc nó trống mà giờ đã có doanh nghiệp (hoặc ngược
      // lại): dừng để admin xem lại, không tự hoán đổi thay admin.
      const expectsSwap = dto.toCompany !== undefined;
      if (
        to.registered !== expectsSwap ||
        (expectsSwap && to.company !== dto.toCompany)
      ) {
        throw new ConflictException(
          `Gian ${to.code} vừa thay đổi. Vui lòng tải lại danh sách gian hàng.`,
        );
      }

      await tx.galaEventStall.update({
        where: { id: to.id },
        data: ownerOf(from),
      });
      await tx.galaEventStall.update({
        where: { id: from.id },
        data: ownerOf(to),
      });
      // Dùng id ảnh đã lấy trước khi chuyển để ảnh hai bên không lẫn vào nhau.
      await tx.galaEventStallImage.updateMany({
        where: { id: { in: from.images.map((image) => image.id) } },
        data: { stallId: to.id },
      });
      if (to.images.length > 0) {
        await tx.galaEventStallImage.updateMany({
          where: { id: { in: to.images.map((image) => image.id) } },
          data: { stallId: from.id },
        });
      }
      return to.registered;
    });

    this.logger.log(
      `Super admin ${adminId} ${swapped ? 'hoán đổi' : 'chuyển'} gian ${fromId} → ${toId} (${slug})`,
    );
    return { stallId: fromId, toStallId: toId, swapped };
  }

  /**
   * Gian trống lại để doanh nghiệp khác đăng ký. Không xóa tệp ảnh: ảnh có thể
   * lấy từ web Đại hội cũ, và kho ảnh dùng chung giữa các môi trường.
   */
  async releaseStall(
    slug: string,
    adminId: string,
    dto: ReleaseGalaStallDto,
  ): Promise<{ stallId: string }> {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const stallId = dto.stallId.trim().toUpperCase();

    await this.prisma.$transaction(async (tx) => {
      // Ghi có điều kiện: chỉ xóa đúng gian đang có doanh nghiệp đó.
      const released = await tx.galaEventStall.updateMany({
        where: {
          id: stallId,
          eventId: event.id,
          registered: true,
          company: dto.company,
        },
        data: {
          registered: false,
          userId: null,
          company: '',
          contactName: '',
          phone: '',
          email: '',
          website: '',
          description: '',
          registeredAt: null,
        },
      });
      if (released.count === 0) {
        throw new ConflictException(STALL_CHANGED_MESSAGE);
      }
      await tx.galaEventStallImage.deleteMany({ where: { stallId } });
    });

    this.logger.log(
      `Super admin ${adminId} xóa đăng ký gian ${stallId} (${slug})`,
    );
    return { stallId };
  }
}
