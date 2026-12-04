import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '../../shims/nest-common';
import { Prisma } from '../../generated/prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../common/services/prisma.service';
import type { ArchiveUploadResult } from '../../logs-retention/archive-storage.adapter';
import { UploadthingStorageAdapter } from '../../logs-retention/uploadthing-storage.adapter';
import { sanitizeJpeg } from '../../thien-su/thien-su-attachment.helper';
import {
  GALA_STALL_ERROR_CODES,
  GALA_STALL_IMAGE_MIN_EDGE,
  GALA_STALL_MAX_IMAGES,
} from '../constants/gala-event.constants';
import { RegisterGalaStallDto } from '../dto/gala-event.dto';
import { AdminUpdateGalaStallDto } from '../dto/admin-gala-stall.dto';
import { GalaEventService } from './gala-event.service';

type GalaDb = Pick<Prisma.TransactionClient, 'galaEventStall'>;

/** Doanh nghiệp tự đăng ký bắt buộc tên và SĐT; Super admin thêm thì ô nào cũng có thể trống. */
type StallInput = Pick<RegisterGalaStallDto, 'stallId'> &
  Partial<
    Pick<
      RegisterGalaStallDto,
      | 'company'
      | 'contactName'
      | 'phoneNumber'
      | 'email'
      | 'website'
      | 'description'
    >
  >;

/**
 * Doanh nghiệp tự đăng ký gian trống trên web Đại hội, như biểu mẫu của web
 * Đại hội cũ: thông tin liên hệ và 1–8 ảnh sản phẩm. Không cần tài khoản; có
 * đăng nhập thì gắn gian với tài khoản. Mỗi SĐT (và mỗi tài khoản) giữ một gian.
 */
@Injectable()
export class GalaStallRegistrationService {
  private readonly logger = new Logger(GalaStallRegistrationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly galaEventService: GalaEventService,
    private readonly storage: UploadthingStorageAdapter,
  ) {}

  async registerStall(
    slug: string,
    dto: StallInput,
    files: Express.Multer.File[],
    userId?: string,
    /** Super admin thêm doanh nghiệp ở /admin: ảnh sản phẩm bổ sung sau cũng được. */
    options: { byAdminId?: string } = {},
  ): Promise<{ stallId: string; code: string }> {
    const images =
      options.byAdminId && files.length === 0 ? [] : this.readImages(files);
    const event = await this.galaEventService.findEventOrThrow(slug);
    const stallId = dto.stallId.trim().toUpperCase();
    const owner = { phone: dto.phoneNumber ?? '', userId: userId ?? null };

    // Kiểm tra trước khi tải ảnh: yêu cầu bị từ chối không tốn chỗ trong kho ảnh.
    await this.assertRegistrable(this.prisma, event.id, stallId, owner);
    const uploaded = await this.uploadImages(images);

    let code: string;
    try {
      code = await this.prisma.$transaction(async (tx) => {
        // Xếp hàng theo SĐT: một số gửi cho hai gian cùng lúc thì chỉ giữ một.
        // Không có SĐT (Super admin thêm) thì xếp hàng theo gian.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`gala-stall:${event.id}:${owner.phone || stallId}`}))`;
        const stall = await this.assertRegistrable(
          tx,
          event.id,
          stallId,
          owner,
        );

        // Ghi có điều kiện: hai doanh nghiệp chọn cùng gian thì chỉ một bên giữ được.
        const claimed = await tx.galaEventStall.updateMany({
          where: { id: stallId, eventId: event.id, registered: false },
          data: {
            registered: true,
            userId: owner.userId,
            company: dto.company ?? '',
            contactName: dto.contactName ?? '',
            phone: owner.phone,
            email: dto.email ?? '',
            website: dto.website ?? '',
            description: dto.description ?? '',
            registeredAt: new Date(),
          },
        });
        if (claimed.count === 0) throw this.stallTaken();

        await tx.galaEventStallImage.deleteMany({ where: { stallId } });
        await tx.galaEventStallImage.createMany({
          data: uploaded.map(({ fileUrl }, sortOrder) => ({
            stallId,
            key: fileUrl,
            sortOrder,
          })),
        });
        return stall.code;
      });
    } catch (error: unknown) {
      await this.discardImages(uploaded);
      throw error;
    }

    this.logger.log(
      `Gian ${code} (${slug}) được đăng ký${
        options.byAdminId
          ? ` bởi Super admin ${options.byAdminId}`
          : owner.userId
            ? ` bởi tài khoản ${owner.userId}`
            : ''
      }`,
    );
    return { stallId, code };
  }

  /**
   * Super admin sửa thông tin gian đã có doanh nghiệp: các ô chữ, gỡ ảnh cũ,
   * thêm ảnh mới (tổng tối đa GALA_STALL_MAX_IMAGES). Ảnh gỡ ra chỉ bỏ khỏi gian.
   */
  async updateStall(
    slug: string,
    adminId: string,
    dto: AdminUpdateGalaStallDto,
    files: Express.Multer.File[],
  ): Promise<{ stallId: string; code: string }> {
    const event = await this.galaEventService.findEventOrThrow(slug);
    const stallId = dto.stallId.trim().toUpperCase();
    const removeIds = (dto.removeImageIds ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);

    const stall = await this.prisma.galaEventStall.findFirst({
      where: { id: stallId, eventId: event.id },
      include: { images: { select: { id: true } } },
    });
    if (!stall) throw new NotFoundException('Không tìm thấy gian hàng này.');
    if (!stall.registered || stall.company !== dto.currentCompany) {
      throw new ConflictException(
        'Gian này vừa thay đổi. Vui lòng tải lại danh sách gian hàng.',
      );
    }
    const kept = stall.images.filter((img) => !removeIds.includes(img.id));
    if (kept.length + files.length > GALA_STALL_MAX_IMAGES) {
      throw new BadRequestException(
        `Tối đa ${GALA_STALL_MAX_IMAGES} ảnh sản phẩm mỗi gian.`,
      );
    }
    const phone = dto.phoneNumber ?? '';
    if (phone && phone !== stall.phone) {
      const held = await this.prisma.galaEventStall.findFirst({
        where: {
          eventId: event.id,
          registered: true,
          phone,
          id: { not: stallId },
        },
        select: { code: true },
      });
      if (held) {
        throw new ConflictException(
          `Số điện thoại này đã đăng ký gian ${held.code}.`,
        );
      }
    }

    const images = files.length ? this.readImages(files) : [];
    const uploaded = await this.uploadImages(images);
    try {
      await this.prisma.$transaction(async (tx) => {
        const changed = await tx.galaEventStall.updateMany({
          where: {
            id: stallId,
            eventId: event.id,
            registered: true,
            company: dto.currentCompany,
          },
          data: {
            company: dto.company ?? '',
            contactName: dto.contactName ?? '',
            phone,
            email: dto.email ?? '',
            website: dto.website ?? '',
            description: dto.description ?? '',
          },
        });
        if (changed.count === 0) {
          throw new ConflictException(
            'Gian này vừa thay đổi. Vui lòng tải lại danh sách gian hàng.',
          );
        }
        if (removeIds.length) {
          await tx.galaEventStallImage.deleteMany({
            where: { stallId, id: { in: removeIds } },
          });
        }
        if (uploaded.length) {
          const last = await tx.galaEventStallImage.aggregate({
            where: { stallId },
            _max: { sortOrder: true },
          });
          const start = (last._max.sortOrder ?? -1) + 1;
          await tx.galaEventStallImage.createMany({
            data: uploaded.map(({ fileUrl }, idx) => ({
              stallId,
              key: fileUrl,
              sortOrder: start + idx,
            })),
          });
        }
      });
    } catch (error: unknown) {
      await this.discardImages(uploaded);
      throw error;
    }
    this.logger.log(
      `Super admin ${adminId} sửa thông tin gian ${stall.code} (${slug})`,
    );
    return { stallId, code: stall.code };
  }

  /** Ném lỗi nếu không đăng ký được; trả về gian nếu được. */
  private async assertRegistrable(
    db: GalaDb,
    eventId: string,
    stallId: string,
    owner: { phone: string; userId: string | null },
  ) {
    const stall = await db.galaEventStall.findFirst({
      where: { id: stallId, eventId },
      select: { id: true, code: true, registered: true },
    });
    if (!stall) throw new NotFoundException('Không tìm thấy gian hàng này.');
    if (stall.registered) throw this.stallTaken();

    // SĐT trống thì không so: nhiều gian Super admin thêm có thể cùng chưa có số.
    const sameOwner = [
      ...(owner.phone ? [{ phone: owner.phone }] : []),
      ...(owner.userId ? [{ userId: owner.userId }] : []),
    ];
    const held = sameOwner.length
      ? await db.galaEventStall.findFirst({
          where: { eventId, registered: true, OR: sameOwner },
          select: { code: true },
        })
      : null;
    if (held) {
      throw new ConflictException({
        message: `Số điện thoại hoặc tài khoản này đã đăng ký gian ${held.code}. Mỗi doanh nghiệp đăng ký một gian; cần đổi gian, vui lòng nhắn Ban tổ chức.`,
        code: GALA_STALL_ERROR_CODES.ALREADY_HAS_STALL,
      });
    }
    return stall;
  }

  private stallTaken(): ConflictException {
    return new ConflictException({
      message:
        'Gian này vừa có doanh nghiệp khác đăng ký. Vui lòng chọn gian còn trống.',
      code: GALA_STALL_ERROR_CODES.STALL_TAKEN,
    });
  }

  private readImages(files: Express.Multer.File[]): Buffer[] {
    if (files.length === 0) {
      throw new BadRequestException('Vui lòng thêm ít nhất 1 ảnh sản phẩm.');
    }
    if (files.length > GALA_STALL_MAX_IMAGES) {
      throw new BadRequestException(
        `Tối đa ${GALA_STALL_MAX_IMAGES} ảnh sản phẩm.`,
      );
    }
    return files.map((file, idx) => {
      const result = sanitizeJpeg(file.buffer);
      if ('reject' in result) {
        throw new BadRequestException(
          `Chưa đọc được ảnh thứ ${idx + 1}. Vui lòng chọn ảnh khác.`,
        );
      }
      if (Math.min(result.width, result.height) < GALA_STALL_IMAGE_MIN_EDGE) {
        throw new BadRequestException(
          `Ảnh thứ ${idx + 1} hơi nhỏ. Vui lòng chọn ảnh rõ hơn.`,
        );
      }
      return Buffer.from(result.jpeg);
    });
  }

  private async uploadImages(images: Buffer[]): Promise<ArchiveUploadResult[]> {
    const results = await Promise.allSettled(
      images.map((image) =>
        this.storage.upload(
          image,
          `gala-gian-hang-${randomUUID()}.jpg`,
          'image/jpeg',
        ),
      ),
    );
    const uploaded = results.flatMap((r) =>
      r.status === 'fulfilled' ? [r.value] : [],
    );
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) {
      await this.discardImages(uploaded);
      this.logger.error(`Tải ảnh gian hàng thất bại: ${String(failed.reason)}`);
      throw new InternalServerErrorException('Chưa lưu được ảnh sản phẩm.');
    }
    return uploaded;
  }

  /** Dọn ảnh đã tải khi không đăng ký được. Không bao giờ ném lỗi. */
  private async discardImages(uploaded: ArchiveUploadResult[]): Promise<void> {
    for (const { fileKey } of uploaded) {
      try {
        await this.storage.delete(fileKey);
      } catch (error: unknown) {
        this.logger.warn(
          `Chưa dọn được ảnh gian hàng ${fileKey}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }
}
