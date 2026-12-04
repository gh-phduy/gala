import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '../../shims/nest-common';
import { Prisma } from '../../generated/prisma/client';
import { createHash } from 'crypto';
import { PrismaService } from '../../common/services/prisma.service';
import {
  GALA_DEFAULT_SLUG,
  GALA_SOURCE_LAYOUT_URL,
  GALA_SOURCE_MAX_LENGTH,
  GALA_SOURCE_TIMEOUT_MS,
  resolveGalaPhotoUrl,
} from '../constants/gala-event.constants';
import { ApplyGalaSeatSyncDto } from '../dto/admin-gala-seat-sync.dto';
import { lockGalaSeatMap } from '../gala-seat-map-lock.util';
import { GalaEventService } from './gala-event.service';
import {
  GalaSeatSyncPlan,
  GalaSourceSeat,
  parseGalaSource,
  planGalaSeatSync,
} from '../gala-seat-sync.util';
import {
  GalaSourceStall,
  GalaStallSyncPlan,
  parseGalaSourceStalls,
  planGalaStallSync,
} from '../gala-stall-sync.util';
import { chunkRows } from '../gala-batch.util';

type GalaDb = Pick<
  Prisma.TransactionClient,
  'galaEventSeat' | 'galaEventStall' | 'actaUser'
>;

interface GalaSource {
  seats: GalaSourceSeat[];
  stalls: GalaSourceStall[];
}

/** Ghế và gian hàng duyệt chung một lần: khóa xem trước gồm cả hai. */
interface GalaSyncPlan {
  previewKey: string;
  seats: GalaSeatSyncPlan;
  stalls: GalaStallSyncPlan;
}

const STALE_MESSAGE =
  'Dữ liệu vừa thay đổi sau khi xem trước. Chưa ghi gì, vui lòng kiểm tra lại bản mới.';

/**
 * Super admin lấy chỗ ngồi và gian hàng từ web Đại hội cũ: xem trước, rồi mới
 * ghi. Luật đối chiếu nằm ở `planGalaSeatSync` và `planGalaStallSync`; xem
 * trước và ghi luôn dùng chung luật đó.
 */
@Injectable()
export class GalaSeatSyncService {
  private readonly logger = new Logger(GalaSeatSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly galaEventService: GalaEventService,
  ) {}

  async preview(slug: string) {
    const event = await this.findSyncableEvent(slug);
    const source = await this.fetchSource();
    const {
      previewKey,
      seats: plan,
      stalls,
    } = await this.buildPlan(this.prisma, event.id, source);
    const phones = await this.galaEventService.resolveTicketPhones(
      this.prisma,
      plan.seatsAfter,
    );

    // Không trả SĐT hay email: người duyệt chỉ cần biết có hay chưa.
    return {
      previewKey,
      source: {
        totalSeats: source.seats.length,
        registered: source.seats.filter((seat) => seat.registered).length,
        totalStalls: source.stalls.length,
        registeredStalls: source.stalls.filter((stall) => stall.registered)
          .length,
      },
      newTables: [...new Set(plan.newSeats.map((seat) => seat.tableNo))],
      newSeatCount: plan.newSeats.length,
      newGuests: plan.newGuests.map(({ data, ...guest }) => ({
        ...guest,
        actaCode: data.actaCode,
        photoUrl: resolveGalaPhotoUrl(data.photoKey),
        hasPhone: Boolean(phones.get(guest.seatId)),
      })),
      updates: plan.updates.map(
        ({ seatId, tableNo, seatNo, fullName, data }) => ({
          seatId,
          tableNo,
          seatNo,
          fullName,
          fields: Object.keys(data),
        }),
      ),
      reviews: plan.reviews,
      unchanged: plan.unchanged,
      withoutPhone: plan.seatsAfter.filter((seat) => !phones.get(seat.id))
        .length,
      // Tên doanh nghiệp vốn hiện công khai trên sơ đồ gian hàng.
      stalls: {
        newCount: stalls.newStalls.length,
        claims: stalls.claims.map(({ stallId, code, company, imageKeys }) => ({
          stallId,
          code,
          company,
          imageCount: imageKeys.length,
        })),
        updates: stalls.updates.map(
          ({ stallId, code, company, data, imageKeys }) => ({
            stallId,
            code,
            company,
            fields: [
              ...Object.keys(data),
              ...(imageKeys.length > 0 ? ['images'] : []),
            ],
          }),
        ),
        reviews: stalls.reviews,
        unchanged: stalls.unchanged,
      },
    };
  }

  /**
   * Tính lại từ đầu sau khi đã khóa sơ đồ, và chỉ ghi nếu vẫn giống hệt bản đã
   * duyệt. Lỗi giữa chừng thì không ghi gì.
   */
  async apply(slug: string, adminId: string, dto: ApplyGalaSeatSyncDto) {
    const event = await this.findSyncableEvent(slug);
    const chosen = new Set(dto.newGuestSeatIds.map((id) => id.toUpperCase()));
    // Tải trước khi khóa: web kia chậm thì không giữ chân người soát vé.
    const source = await this.fetchSource();

    let result: {
      addedSeats: number;
      addedGuests: number;
      updated: number;
      addedStalls: number;
      claimedStalls: number;
      updatedStalls: number;
    };
    try {
      result = await this.prisma.$transaction(
        async (tx) => {
          await lockGalaSeatMap(tx, event.id);
          const plan = await this.buildPlan(tx, event.id, source);
          if (plan.previewKey !== dto.previewKey) {
            throw new ConflictException(STALE_MESSAGE);
          }
          const newGuests = plan.seats.newGuests.filter(({ seatId }) =>
            chosen.has(seatId),
          );
          if (newGuests.length !== chosen.size) {
            throw new BadRequestException(
              'Có khách được chọn không nằm trong bản xem trước. Vui lòng tải lại dữ liệu.',
            );
          }
          await this.write(tx, event.id, { ...plan.seats, newGuests });
          await this.writeStalls(tx, event.id, plan.stalls);
          return {
            addedSeats: plan.seats.newSeats.length,
            addedGuests: newGuests.length,
            updated: plan.seats.updates.length,
            addedStalls: plan.stalls.newStalls.length,
            claimedStalls: plan.stalls.claims.length,
            updatedStalls: plan.stalls.updates.length,
          };
        },
        // Ghi hàng trăm khách qua mạng tới Supabase: để dư thời gian (server cũ: 30s).
        { timeout: 60_000, maxWait: 15_000 },
      );
    } catch (error: unknown) {
      // Một tài khoản vừa tự đặt chỗ đúng lúc được gắn vào ghế khác, hay một gian
      // vừa được thêm cùng mã hoặc cùng vị trí.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(STALE_MESSAGE);
      }
      throw error;
    }

    this.logger.log(
      `Super admin ${adminId} đồng bộ chỗ ngồi và gian hàng (${slug}): ${JSON.stringify(result)}`,
    );
    return result;
  }

  private async findSyncableEvent(slug: string) {
    const event = await this.galaEventService.findEventOrThrow(slug);
    if (event.slug !== GALA_DEFAULT_SLUG) {
      throw new BadRequestException(
        'Sự kiện này không lấy dữ liệu từ web Đại hội.',
      );
    }
    return event;
  }

  private async fetchSource(): Promise<GalaSource> {
    try {
      const res = await fetch(GALA_SOURCE_LAYOUT_URL, {
        headers: { Accept: 'application/json' },
        // Workers không có `redirect: 'error'`: dùng 'manual' và coi 3xx là lỗi.
        redirect: 'manual',
        signal: AbortSignal.timeout(GALA_SOURCE_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.text();
      if (body.length > GALA_SOURCE_MAX_LENGTH) {
        throw new Error('dữ liệu quá lớn');
      }
      const payload: unknown = JSON.parse(body);
      return {
        seats: parseGalaSource(payload),
        stalls: parseGalaSourceStalls(payload),
      };
    } catch (error: unknown) {
      this.logger.warn(
        `Chưa lấy được dữ liệu web Đại hội: ${error instanceof Error ? error.message : String(error)}`,
      );
      // Không dùng mã 5xx: bộ lọc lỗi chung che câu báo của mọi lỗi 5xx.
      throw new HttpException(
        'Chưa lấy được dữ liệu từ web Đại hội. Chưa ghi gì, vui lòng thử lại sau.',
        HttpStatus.FAILED_DEPENDENCY,
      );
    }
  }

  private async buildPlan(
    db: GalaDb,
    eventId: string,
    source: GalaSource,
  ): Promise<GalaSyncPlan> {
    const local = await db.galaEventSeat.findMany({
      where: { eventId },
      include: {
        invitation: { select: { id: true, userId: true, code: true } },
      },
      orderBy: [{ tableNo: 'asc' }, { seatNo: 'asc' }],
    });
    const codes = new Set(
      [...source.seats, ...local].flatMap((seat) =>
        seat.actaCode ? [seat.actaCode.trim().toUpperCase()] : [],
      ),
    );
    const accounts = await db.actaUser.findMany({
      where: {
        // Mã trên ghế viết hoa, referenceId của tài khoản phần lớn thì không.
        referenceId: { in: [...codes], mode: 'insensitive' },
      },
      select: {
        id: true,
        referenceId: true,
        fullName: true,
        phoneNumber: true,
        email: true,
      },
    });
    const localStalls = await db.galaEventStall.findMany({
      where: { eventId },
      include: { images: { select: { key: true } } },
    });
    const seats = planGalaSeatSync(source.seats, local, accounts);
    const stalls = planGalaStallSync(source.stalls, localStalls);
    return {
      previewKey: createHash('sha256')
        .update(`${seats.previewKey}:${stalls.previewKey}`)
        .digest('hex')
        .slice(0, 24),
      seats,
      stalls,
    };
  }

  private async write(
    tx: Prisma.TransactionClient,
    eventId: string,
    plan: GalaSeatSyncPlan,
  ): Promise<void> {
    for (const batch of chunkRows(plan.newSeats)) {
      await tx.galaEventSeat.createMany({
        data: batch.map(({ id, tableNo, seatNo }) => ({
          id,
          eventId,
          tableNo,
          seatNo,
        })),
      });
    }

    for (const { seatId, data } of plan.updates) {
      await tx.galaEventSeat.update({ where: { id: seatId }, data });
      // Thiệp đã cấp giữ bản riêng của mã và tài khoản; chỉ điền chỗ còn trống.
      if (data.userId) {
        await tx.galaInvitation.updateMany({
          where: { eventId, seatId, userId: null },
          data: { userId: data.userId },
        });
      }
      if (data.actaCode) {
        await tx.galaInvitation.updateMany({
          where: { eventId, seatId, code: '' },
          data: { code: data.actaCode },
        });
      }
    }

    const registeredAt = new Date();
    for (const { seatId, data } of plan.newGuests) {
      const claimed = await tx.galaEventSeat.updateMany({
        where: { id: seatId, eventId, registered: false },
        data: { ...data, registered: true, registeredAt, heldFor: '' },
      });
      if (claimed.count !== 1) throw new ConflictException(STALE_MESSAGE);
    }
  }

  /**
   * Gian trống chỉ nhận doanh nghiệp khi vẫn còn trống lúc ghi; có người vừa đăng
   * ký đúng lúc đó thì dừng cả lần đồng bộ để Super admin xem lại.
   */
  private async writeStalls(
    tx: Prisma.TransactionClient,
    eventId: string,
    plan: GalaStallSyncPlan,
  ): Promise<void> {
    const registeredAt = new Date();
    if (plan.newStalls.length > 0) {
      for (const batch of chunkRows(plan.newStalls)) {
        await tx.galaEventStall.createMany({
          data: batch.map(({ imageKeys, ...stall }) => ({
            ...stall,
            eventId,
            registeredAt: stall.registered ? registeredAt : null,
          })),
        });
      }
      await this.addStallImages(
        tx,
        plan.newStalls.map(({ id, imageKeys }) => ({ stallId: id, imageKeys })),
      );
    }

    for (const { stallId, data } of plan.claims) {
      const claimed = await tx.galaEventStall.updateMany({
        where: { id: stallId, eventId, registered: false },
        data: { ...data, registered: true, registeredAt },
      });
      if (claimed.count !== 1) throw new ConflictException(STALE_MESSAGE);
    }
    // Gian trống không có ảnh của ai; dọn phòng khi còn sót rồi mới thêm.
    await tx.galaEventStallImage.deleteMany({
      where: { stallId: { in: plan.claims.map(({ stallId }) => stallId) } },
    });
    await this.addStallImages(tx, plan.claims);

    for (const { stallId, data } of plan.updates) {
      if (Object.keys(data).length > 0) {
        await tx.galaEventStall.update({ where: { id: stallId }, data });
      }
    }
    await this.addStallImages(tx, plan.updates);
  }

  private async addStallImages(
    tx: Prisma.TransactionClient,
    stalls: Array<{ stallId: string; imageKeys: string[] }>,
  ): Promise<void> {
    const data = stalls.flatMap(({ stallId, imageKeys }) =>
      imageKeys.map((key, sortOrder) => ({ stallId, key, sortOrder })),
    );
    for (const batch of chunkRows(data)) {
      await tx.galaEventStallImage.createMany({ data: batch });
    }
  }
}
