import { PrismaPg } from '@prisma/adapter-pg';
import { GalaResponseCache } from './gala-response-cache';
import { PrismaClient } from './generated/prisma/client';
import { ActaApi, readBearer, type ActaProfile } from './acta/acta-api';
import { GALA_PHOTO_PATH, UploadthingStorageAdapter } from './logs-retention/uploadthing-storage.adapter';
import { HttpException } from './shims/nest-common';
import { validateDto } from './gala/validate';
import {
  GALA_GUEST_PHOTO_MAX_BYTES,
  GALA_LETTER_MAX_BYTES,
  GALA_STALL_IMAGE_MAX_BYTES,
  GALA_STALL_MAX_IMAGES,
} from './gala/constants/gala-event.constants';
import { RegisterGalaStallDto } from './gala/dto/gala-event.dto';
import {
  AdminGalaGuestsQueryDto,
  ConfirmGalaCheckInDto,
  LookupGalaPhoneDto,
  UndoGalaCheckInDto,
} from './gala/dto/admin-gala-check-in.dto';
import {
  AssignGalaMemberDto,
  ChangeGalaSeatDto,
  ClearGalaTableDto,
  ReleaseGalaSeatDto,
  SearchGalaMembersDto,
} from './gala/dto/admin-gala-seat.dto';
import { SetGalaInvitationEnabledDto } from './gala/dto/admin-gala-event.dto';
import { ApplyGalaSeatSyncDto } from './gala/dto/admin-gala-seat-sync.dto';
import {
  AdminRegisterGalaStallDto,
  AdminUpdateGalaStallDto,
  ChangeGalaStallDto,
  ReleaseGalaStallDto,
} from './gala/dto/admin-gala-stall.dto';
import { SaveGalaTableRepDto } from './gala/dto/admin-gala-table-rep.dto';
import {
  AdminCreateGalaGuestDto,
  UpdateGalaGuestInfoDto,
} from './gala/dto/admin-gala-guest-letter.dto';
import { readGalaLetter } from './gala/gala-letter-reader';
import { fillGalaActaPhones } from './gala/gala-acta-phone.util';
import { GALA_SEAT_ID_PATTERN } from './gala/constants/gala-event.constants';
import { GalaEventService } from './gala/services/gala-event.service';
import { GalaCheckInService } from './gala/services/gala-check-in.service';
import { GalaGuestBookingService } from './gala/services/gala-guest-booking.service';
import { GalaSeatAdminService } from './gala/services/gala-seat-admin.service';
import { GalaSeatSyncService } from './gala/services/gala-seat-sync.service';
import { GalaStallAdminService } from './gala/services/gala-stall-admin.service';
import { GalaStallRegistrationService } from './gala/services/gala-stall-registration.service';
import { GalaTableRepService } from './gala/services/gala-table-rep.service';

export interface Env {
  ASSETS: Fetcher;
  /** Chuỗi kết nối Postgres của Supabase (secret, đặt bằng `wrangler secret put`). */
  DATABASE_URL: string;
  /** Mặc định https://api.acta.vn */
  ACTA_API_URL?: string;
  /**
   * Chỉ đặt trong .dev.vars: "1" thì /admin trên localhost vào thẳng bằng
   * Super admin giả, không cần dán token. Bản deploy không có biến này.
   */
  GALA_DEV_LOGIN?: string;
  /** Khóa OpenAI để đọc ảnh thư mời ở /admin (secret; trên máy đặt trong .dev.vars). */
  OPENAI_API_KEY?: string;
  /** Model đọc thư, mặc định gpt-6.1-terra. */
  OPENAI_LETTER_MODEL?: string;
  /** Bản lưu tạm dùng chung giữa các isolate (worker/gala-response-cache.ts). */
  GALA_CACHE?: DurableObjectNamespace<GalaResponseCache>;
}

/** Mọi service của một request, dựng tay thay cho DI của NestJS. */
function buildServices(prisma: PrismaClient, env: Env) {
  const galaEvent = new GalaEventService(prisma);
  const checkIn = new GalaCheckInService(prisma, galaEvent);
  const storage = new UploadthingStorageAdapter(prisma);
  return {
    acta: new ActaApi((env.ACTA_API_URL || 'https://api.acta.vn').replace(/\/+$/, ''), prisma),
    galaEvent,
    checkIn,
    guestBooking: new GalaGuestBookingService(prisma, galaEvent, storage),
    stallRegistration: new GalaStallRegistrationService(prisma, galaEvent, storage),
    seatAdmin: new GalaSeatAdminService(prisma, galaEvent, checkIn),
    seatSync: new GalaSeatSyncService(prisma, galaEvent),
    stallAdmin: new GalaStallAdminService(prisma, galaEvent),
    tableReps: new GalaTableRepService(prisma, galaEvent),
  };
}
type Services = ReturnType<typeof buildServices>;

interface Ctx {
  request: Request;
  url: URL;
  env: Env;
  params: Record<string, string>;
  services: Services;
  prisma: PrismaClient;
}

type Handler = (ctx: Ctx) => Promise<unknown>;

const NO_STORE = { 'Cache-Control': 'no-store' };

function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(data ?? null), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE, ...headers },
  });
}

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpException('Dữ liệu gửi lên không đúng định dạng.', 400);
  }
}

/** Dựng tệp kiểu multer từ FormData; quá cỡ thì 413 như multer. */
async function readFiles(
  form: FormData,
  field: string,
  maxBytes: number,
  maxFiles: number,
): Promise<Express.Multer.File[]> {
  const entries = form.getAll(field).filter((v): v is File => typeof v !== 'string');
  if (entries.length > maxFiles) {
    throw new HttpException('Too many files', 413);
  }
  const files: Express.Multer.File[] = [];
  for (const file of entries) {
    if (file.size > maxBytes) throw new HttpException('File too large', 413);
    files.push({
      fieldname: field,
      originalname: file.name,
      mimetype: file.type,
      size: file.size,
      buffer: Buffer.from(await file.arrayBuffer()),
    });
  }
  return files;
}

function formFields(form: FormData): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === 'string') fields[key] = value;
  }
  return fields;
}

async function readForm(request: Request): Promise<FormData> {
  try {
    return await request.formData();
  } catch {
    throw new HttpException('Biểu mẫu gửi lên không đọc được. Vui lòng thử lại.', 400);
  }
}

// Mức sàn chống gửi dồn theo địa chỉ mạng (thay ThrottlerGuard của server).
const hits = new Map<string, number[]>();
function throttle(request: Request, bucket: string, limit: number, windowMs: number) {
  const ip = request.headers.get('cf-connecting-ip') ?? 'chung';
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    throw new HttpException(
      'Quý vị gửi hơi nhiều lần. Vui lòng chờ ít phút rồi thử lại.',
      429,
    );
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.delete(hits.keys().next().value as string);
}

/** Token giả của chế độ thử trên máy; chỉ có nghĩa khi devLogin() đúng. */
const DEV_LOGIN_TOKEN = 'gala-dev-local-admin';
const DEV_ADMIN: ActaProfile = {
  id: 'dev-local-admin',
  referenceId: 'vn-00000',
  fullName: 'Admin thử trên máy',
  role: 'admin',
  avatarUrl: null,
  phoneNumber: null,
  email: null,
};

/** Bỏ qua đăng nhập: cần cả biến .dev.vars lẫn đang mở bằng localhost. */
function devLogin(ctx: Ctx): boolean {
  return (
    ctx.env.GALA_DEV_LOGIN === '1' &&
    (ctx.url.hostname === 'localhost' || ctx.url.hostname === '127.0.0.1')
  );
}

function isDevToken(ctx: Ctx, token: string | null | undefined): boolean {
  return devLogin(ctx) && token === DEV_LOGIN_TOKEN;
}

async function optionalMember(ctx: Ctx): Promise<ActaProfile | undefined> {
  const token = readBearer(ctx.request);
  if (isDevToken(ctx, token)) return undefined;
  return token ? ctx.services.acta.verify(token) : undefined;
}

async function requireMember(ctx: Ctx): Promise<ActaProfile> {
  const token = readBearer(ctx.request);
  if (!token) throw new HttpException('Vui lòng đăng nhập tài khoản ACTA.', 401);
  if (isDevToken(ctx, token)) {
    throw new HttpException('Admin thử trên máy không có ghế thành viên.', 401);
  }
  return ctx.services.acta.verify(token);
}

async function requireSuperAdmin(ctx: Ctx): Promise<{ admin: ActaProfile; token: string }> {
  const token = readBearer(ctx.request);
  if (!token) throw new HttpException('Vui lòng dán token Super admin.', 401);
  if (isDevToken(ctx, token)) return { admin: DEV_ADMIN, token };
  return { admin: await ctx.services.acta.verifySuperAdmin(token), token };
}

const PUBLIC = '/api/gala-events';

/** Bản lưu tạm sơ đồ công khai theo slug (mỗi isolate một bản). */
const LAYOUT_CACHE_MS = 5_000;
const layoutCache = new Map<string, { body: string; at: number }>();
// Trang admin (danh sách khách, đại diện bàn…) cũng tự tải lại liên tục: lưu tạm
// theo token + URL, nên chỉ đúng người đã được duyệt mới nhận lại bản lưu.
const ADMIN_CACHE_MS = 5_000;
const adminCache = new Map<string, { body: string; at: number }>();
const SEATING_BY_ORGANIZER =
  'Chỗ ngồi tại Đại hội do Ban tổ chức sắp xếp. Quý vị vui lòng nhắn Zalo Ban tổ chức 0912.880.330.';
const ADMIN = '/api/admin/gala-events';

const routes: Array<[string, string, Handler]> = [
  // Chế độ thử trên máy: trang /admin lấy token giả ở đây để vào thẳng.
  ['GET', '/api/auth/dev-login', async (ctx) => {
    if (!devLogin(ctx)) throw new HttpException('Not found', 404);
    return { accessToken: DEV_LOGIN_TOKEN };
  }],

  // Trang /admin kiểm token: chỉ Super admin qua được.
  ['GET', '/api/auth/current-user', async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    return { id: admin.id, referenceId: admin.referenceId, fullName: admin.fullName, role: admin.role };
  }],

  ['GET', `${PUBLIC}/active-popup`, async (ctx) => {
    const user = await optionalMember(ctx);
    return ctx.services.galaEvent.getActivePopup(user?.id);
  }],
  // Không còn đăng nhập hội viên: sơ đồ như nhau cho mọi người, nên không hỏi
  // ACTA và lưu tạm được (xem layoutCache trong fetch).
  ['GET', `${PUBLIC}/:slug/layout`, async (ctx) =>
    ctx.services.galaEvent.getLayout(ctx.params.slug)],
  ['GET', `${PUBLIC}/:slug/my-invitation`, async (ctx) => {
    const user = await requireMember(ctx);
    return ctx.services.galaEvent.getMyInvitation(ctx.params.slug, user.id);
  }],
  // Từ 04/12/2026 chỗ ngồi chỉ do Ban tổ chức xếp ở /admin: khách không tự chọn
  // ghế, không đăng nhập ACTA. Giữ hai đường dẫn để bản web cũ còn mở nhận câu báo rõ.
  ['POST', `${PUBLIC}/:slug/confirm-seat`, async () => {
    throw new HttpException(SEATING_BY_ORGANIZER, 403);
  }],
  ['POST', `${PUBLIC}/:slug/guest-bookings`, async () => {
    throw new HttpException(SEATING_BY_ORGANIZER, 403);
  }],
  ['GET', `${PUBLIC}/:slug/invitations/:invitationSlug`, async (ctx) =>
    ctx.services.galaEvent.getPublicInvitation(ctx.params.slug, ctx.params.invitationSlug)],
  ['POST', `${PUBLIC}/:slug/invitations/:invitationSlug/open`, async (ctx) =>
    ctx.services.galaEvent.recordInvitationOpen(ctx.params.slug, ctx.params.invitationSlug)],
  ['POST', `${PUBLIC}/:slug/stalls/register`, async (ctx) => {
    throttle(ctx.request, 'gala-stall', 20, 10 * 60_000);
    const user = await optionalMember(ctx);
    const form = await readForm(ctx.request);
    const images = await readFiles(form, 'images', GALA_STALL_IMAGE_MAX_BYTES, GALA_STALL_MAX_IMAGES);
    const dto = await validateDto(RegisterGalaStallDto, formFields(form));
    return ctx.services.stallRegistration.registerStall(ctx.params.slug, dto, images, user?.id);
  }],

  ['POST', `${ADMIN}/:slug/lookup-phone`, async (ctx) => {
    await requireSuperAdmin(ctx);
    const dto = await validateDto(LookupGalaPhoneDto, await readJson(ctx.request));
    return ctx.services.checkIn.lookupAdminGuestsByPhone(ctx.params.slug, dto);
  }],
  ['POST', `${ADMIN}/:slug/confirm-check-in`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const dto = await validateDto(ConfirmGalaCheckInDto, await readJson(ctx.request));
    return ctx.services.checkIn.confirmAdminCheckIn(ctx.params.slug, admin.id, dto);
  }],
  ['POST', `${ADMIN}/:slug/undo-check-in`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const dto = await validateDto(UndoGalaCheckInDto, await readJson(ctx.request));
    return ctx.services.checkIn.undoAdminCheckIn(ctx.params.slug, admin.id, dto);
  }],
  ['POST', `${ADMIN}/:slug/change-seat`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const dto = await validateDto(ChangeGalaSeatDto, await readJson(ctx.request));
    return ctx.services.seatAdmin.changeSeat(ctx.params.slug, admin.id, dto);
  }],
  ['POST', `${ADMIN}/:slug/tables/clear`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const dto = await validateDto(ClearGalaTableDto, await readJson(ctx.request));
    return ctx.services.seatAdmin.clearTable(ctx.params.slug, admin.id, dto);
  }],
  ['POST', `${ADMIN}/:slug/release-seat`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const dto = await validateDto(ReleaseGalaSeatDto, await readJson(ctx.request));
    return ctx.services.seatAdmin.releaseSeat(ctx.params.slug, admin.id, dto);
  }],
  ['POST', `${ADMIN}/:slug/invitation-enabled`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const dto = await validateDto(SetGalaInvitationEnabledDto, await readJson(ctx.request));
    return ctx.services.galaEvent.setInvitationEnabled(ctx.params.slug, admin.id, dto.enabled);
  }],
  ['POST', `${ADMIN}/:slug/member-search`, async (ctx) => {
    const { token } = await requireSuperAdmin(ctx);
    const dto = await validateDto(SearchGalaMembersDto, await readJson(ctx.request));
    // Kéo thành viên khớp từ api.acta.vn về bản sao trước, rồi tìm như server cũ.
    if (!isDevToken(ctx, token)) await ctx.services.acta.syncMembers(token, dto.query);
    return ctx.services.seatAdmin.searchMembers(ctx.params.slug, dto);
  }],
  ['POST', `${ADMIN}/:slug/assign-member`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const dto = await validateDto(AssignGalaMemberDto, await readJson(ctx.request));
    return ctx.services.seatAdmin.assignMember(ctx.params.slug, admin.id, dto);
  }],
  ['POST', `${ADMIN}/:slug/seat-sync/preview`, async (ctx) => {
    await requireSuperAdmin(ctx);
    return ctx.services.seatSync.preview(ctx.params.slug);
  }],
  ['POST', `${ADMIN}/:slug/seat-sync/apply`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const dto = await validateDto(ApplyGalaSeatSyncDto, await readJson(ctx.request));
    return ctx.services.seatSync.apply(ctx.params.slug, admin.id, dto);
  }],
  ['GET', `${ADMIN}/:slug/stalls`, async (ctx) => {
    await requireSuperAdmin(ctx);
    return ctx.services.stallAdmin.listStalls(ctx.params.slug);
  }],
  ['POST', `${ADMIN}/:slug/stalls/change`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const dto = await validateDto(ChangeGalaStallDto, await readJson(ctx.request));
    return ctx.services.stallAdmin.changeStall(ctx.params.slug, admin.id, dto);
  }],
  // Super admin thêm doanh nghiệp vào gian trống (ảnh sản phẩm không bắt buộc).
  ['POST', `${ADMIN}/:slug/stalls/register`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const form = await readForm(ctx.request);
    const images = await readFiles(form, 'images', GALA_STALL_IMAGE_MAX_BYTES, GALA_STALL_MAX_IMAGES);
    const dto = await validateDto(AdminRegisterGalaStallDto, formFields(form));
    return ctx.services.stallRegistration.registerStall(
      ctx.params.slug,
      dto,
      images,
      undefined,
      { byAdminId: admin.id },
    );
  }],
  ['POST', `${ADMIN}/:slug/stalls/update`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const form = await readForm(ctx.request);
    const images = await readFiles(form, 'images', GALA_STALL_IMAGE_MAX_BYTES, GALA_STALL_MAX_IMAGES);
    const dto = await validateDto(AdminUpdateGalaStallDto, formFields(form));
    return ctx.services.stallRegistration.updateStall(ctx.params.slug, admin.id, dto, images);
  }],
  ['POST', `${ADMIN}/:slug/stalls/release`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const dto = await validateDto(ReleaseGalaStallDto, await readJson(ctx.request));
    return ctx.services.stallAdmin.releaseStall(ctx.params.slug, admin.id, dto);
  }],
  ['GET', `${ADMIN}/:slug/table-reps`, async (ctx) => {
    await requireSuperAdmin(ctx);
    return ctx.services.tableReps.listReps(ctx.params.slug);
  }],
  ['POST', `${ADMIN}/:slug/table-reps`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const dto = await validateDto(SaveGalaTableRepDto, await readJson(ctx.request));
    return ctx.services.tableReps.saveRep(ctx.params.slug, admin, dto);
  }],
  // Đọc ảnh thư mời bằng OpenAI: trả về các ô để admin xem lại, không lưu gì.
  ['POST', `${ADMIN}/:slug/letters/read`, async (ctx) => {
    await requireSuperAdmin(ctx);
    throttle(ctx.request, 'gala-letter', 60, 10 * 60_000);
    const form = await readForm(ctx.request);
    const [letter] = await readFiles(form, 'letter', GALA_LETTER_MAX_BYTES, 1);
    if (!letter) throw new HttpException('Vui lòng chọn ảnh thư mời.', 400);
    return { letter: await readGalaLetter(ctx.env, letter) };
  }],
  ['POST', `${ADMIN}/:slug/guests/create`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const form = await readForm(ctx.request);
    const [photo] = await readFiles(form, 'photo', GALA_GUEST_PHOTO_MAX_BYTES, 1);
    const dto = await validateDto(AdminCreateGalaGuestDto, formFields(form));
    const { seatId } = await ctx.services.guestBooking.adminCreateGuest(
      ctx.params.slug,
      admin.id,
      dto,
      photo,
    );
    return ctx.services.checkIn.getAdminGuest(ctx.params.slug, seatId);
  }],
  // Khách có mã VN chưa có SĐT: lấy từ api.acta.vn. Có seatId thì chỉ khách
  // đó và trả lại khách; không có thì một lượt GALA_ACTA_PHONE_BATCH khách, bỏ
  // qua `skip` khách đầu (đã hỏi mà ACTA không có số).
  ['POST', `${ADMIN}/:slug/guests/acta-phones`, async (ctx) => {
    const { token } = await requireSuperAdmin(ctx);
    const body = (await readJson(ctx.request)) as { seatId?: unknown; skip?: unknown };
    const seatId =
      typeof body.seatId === 'string' && GALA_SEAT_ID_PATTERN.test(body.seatId)
        ? body.seatId.toUpperCase()
        : undefined;
    const event = await ctx.services.galaEvent.findEventOrThrow(ctx.params.slug);
    if (isDevToken(ctx, token)) {
      // Trên máy không có tài khoản ACTA thật để hỏi.
      return { checked: 0, found: 0, remaining: 0 };
    }
    const result = await fillGalaActaPhones({
      prisma: ctx.prisma,
      acta: ctx.services.acta,
      galaEvent: ctx.services.galaEvent,
      adminToken: token,
      eventId: event.id,
      seatId,
      skip: typeof body.skip === 'number' ? body.skip : 0,
    });
    if (!seatId) return result;
    const { guest } = await ctx.services.checkIn.getAdminGuest(ctx.params.slug, seatId);
    return { ...result, guest };
  }],
  ['POST', `${ADMIN}/:slug/guests/update-info`, async (ctx) => {
    const { admin } = await requireSuperAdmin(ctx);
    const dto = await validateDto(UpdateGalaGuestInfoDto, await readJson(ctx.request));
    return ctx.services.seatAdmin.updateGuestInfo(ctx.params.slug, admin.id, dto);
  }],
  ['GET', `${ADMIN}/:slug/guests`, async (ctx) => {
    await requireSuperAdmin(ctx);
    const query = await validateDto(AdminGalaGuestsQueryDto, Object.fromEntries(ctx.url.searchParams));
    return ctx.services.checkIn.listAdminGuests(ctx.params.slug, query);
  }],
  ['GET', `${ADMIN}/:slug/guests/:seatId`, async (ctx) => {
    await requireSuperAdmin(ctx);
    return ctx.services.checkIn.getAdminGuest(ctx.params.slug, ctx.params.seatId);
  }],
];

const compiled = routes.map(([method, path, handler]) => {
  const names: string[] = [];
  const pattern = new RegExp(
    `^${path.replace(/:([a-zA-Z]+)/g, (_, name: string) => {
      names.push(name);
      return '([^/]+)';
    })}/?$`,
  );
  return { method, pattern, names, handler };
});

function match(method: string, pathname: string) {
  let pathMatched = false;
  for (const route of compiled) {
    const m = route.pattern.exec(pathname);
    if (!m) continue;
    pathMatched = true;
    if (route.method !== method) continue;
    const params: Record<string, string> = {};
    route.names.forEach((name, i) => {
      params[name] = decodeURIComponent(m[i + 1]);
    });
    return { handler: route.handler, params };
  }
  return pathMatched ? 'method' : null;
}

async function servePhoto(prisma: PrismaClient, id: string): Promise<Response> {
  const photo = /^[0-9a-f-]{36}$/i.test(id)
    ? await prisma.galaPhoto.findUnique({ where: { id } })
    : null;
  if (!photo) return json({ statusCode: 404, message: 'Không tìm thấy ảnh.' }, 404);
  return new Response(photo.data, {
    headers: {
      'Content-Type': photo.contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/** Ảnh khách, ảnh gian hàng ở web Đại hội cũ và kho ảnh ACTA (như /api/proxy-image của social). */
const PROXY_HOSTS: RegExp[] = [
  /(^|\.)actapilot\.com$/,
  /(^|\.)acta\.vn$/,
  /(^|\.)utfs\.io$/,
  /(^|\.)ufs\.sh$/,
];
const PROXY_MAX_BYTES = 8 * 1024 * 1024;

/** Thiệp mời vẽ ảnh lên canvas: ảnh phải cùng tên miền thì mới tải thiệp về được. */
async function proxyImage(url: URL): Promise<Response> {
  const fail = (status: number, message: string) => json({ statusCode: status, message }, status);
  let target: URL;
  try {
    target = new URL(url.searchParams.get('url') ?? '');
  } catch {
    return fail(400, 'Invalid url');
  }
  if (target.protocol !== 'https:' && target.protocol !== 'http:') return fail(400, 'Unsupported protocol');
  if (!PROXY_HOSTS.some((re) => re.test(target.hostname))) return fail(403, 'Host not allowed');
  let upstream: Response;
  try {
    upstream = await fetch(target.toString(), {
      headers: { Accept: 'image/*' },
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
      cf: { cacheEverything: true, cacheTtl: 86_400 },
    });
  } catch {
    return fail(502, 'Upstream fetch failed');
  }
  if (!upstream.ok || !upstream.body) return fail(upstream.status >= 400 ? upstream.status : 502, 'Upstream fetch failed');
  const contentType = upstream.headers.get('content-type') ?? '';
  if (!contentType.startsWith('image/')) return fail(415, 'Not an image');
  const length = Number(upstream.headers.get('content-length') ?? '0');
  if (length > PROXY_MAX_BYTES) return fail(413, 'Image too large');
  return new Response(upstream.body, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=604800, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/**
 * Chuỗi copy từ Supabase hay dính dấu nháy, khoảng trắng, cặp ngoặc của
 * `[YOUR-PASSWORD]`, hoặc mật khẩu có `@ # / ? :` chưa mã hóa nên không phải URL
 * hợp lệ. Mật khẩu là phần giữa dấu `:` sau tên đăng nhập và dấu `@` cuối cùng.
 */
export function normalizeDatabaseUrl(raw: string): string | null {
  const value = raw.trim().replace(/^["']|["']$/g, '').trim();
  const match = /^(postgres(?:ql)?:\/\/)([^:/@]+):(.*)@([^@/]+\/[^@]*)$/.exec(value);
  if (!match) {
    try {
      return new URL(value).protocol.startsWith('postgres') ? value : null;
    } catch {
      return null;
    }
  }
  const [, scheme, user, rawPassword, rest] = match;
  let password = rawPassword;
  if (password.startsWith('[') && password.endsWith(']')) password = password.slice(1, -1);
  try {
    // Đã mã hóa sẵn thì giải ra trước để không mã hóa hai lần.
    password = decodeURIComponent(password);
  } catch {
    // Có dấu % lẻ: coi là ký tự thường.
  }
  const candidate = `${scheme}${user}:${encodeURIComponent(password)}@${rest}`;
  try {
    new URL(candidate);
    return candidate;
  } catch {
    return null;
  }
}

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method === 'GET' && url.pathname === '/api/proxy-image') {
    return proxyImage(url);
  }
  if (!env.DATABASE_URL) {
    return json({ statusCode: 503, message: 'Máy chủ chưa được nối cơ sở dữ liệu (DATABASE_URL).' }, 503);
  }
  const connectionString = normalizeDatabaseUrl(env.DATABASE_URL);
  if (!connectionString) {
    console.error('[gala] DATABASE_URL không đúng dạng postgresql://user:mật-khẩu@host:cổng/db');
    return json({ statusCode: 503, message: 'Chuỗi kết nối cơ sở dữ liệu chưa đúng. Vui lòng đặt lại DATABASE_URL.' }, 503);
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    if (request.method === 'GET' && url.pathname.startsWith(GALA_PHOTO_PATH)) {
      return await servePhoto(prisma, url.pathname.slice(GALA_PHOTO_PATH.length));
    }
    const found = match(request.method, url.pathname);
    if (found === null) return json({ statusCode: 404, message: `Cannot ${request.method} ${url.pathname}` }, 404);
    if (found === 'method') return json({ statusCode: 405, message: 'Method Not Allowed' }, 405);
    const ctx: Ctx = { request, url, env, params: found.params, services: buildServices(prisma, env), prisma };
    const result = await found.handler(ctx);
    return json(result, request.method === 'POST' ? 201 : 200);
  } catch (error: unknown) {
    if (error instanceof HttpException) {
      return json(error.getResponse(), error.getStatus());
    }
    console.error('[gala] Lỗi không mong đợi:', error instanceof Error ? (error.stack ?? error.message) : String(error));
    return json({ statusCode: 500, message: 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.' }, 500);
  } finally {
    // Kết nối đã bị máy chủ cắt thì $disconnect có thể treo mãi và Cloudflare
    // hủy request: không chờ quá 1 giây.
    await Promise.race([
      prisma.$disconnect().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 1000)),
    ]);
  }
}

/** Bản dùng chung còn mới trong bao lâu (mọi thay đổi qua API đều xóa ngay). */
const SHARED_CACHE_MS = 30_000;

function jsonText(body: string): Response {
  return new Response(body, {
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE },
  });
}

function sharedCache(env: Env): DurableObjectStub<GalaResponseCache> | null {
  if (!env.GALA_CACHE) return null;
  return env.GALA_CACHE.get(env.GALA_CACHE.idFromName('gala-v1'));
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * GET đọc nhiều: lấy từ bản trong isolate (5 giây), rồi bản dùng chung (30 giây),
 * chỉ khi cả hai trống mới đọc DB. Bản dùng chung lỗi thì vẫn đọc DB như cũ.
 */
async function cachedGet(
  request: Request,
  env: Env,
  url: URL,
  ctx: ExecutionContext,
  local: Map<string, { body: string; at: number }>,
  localMs: number,
  key: string,
): Promise<Response> {
  const hit = local.get(key);
  if (hit && Date.now() - hit.at < localMs) return jsonText(hit.body);
  const stub = sharedCache(env);
  let gen = -1;
  if (stub) {
    try {
      const shared = await stub.read(key, SHARED_CACHE_MS);
      if (shared.body !== null) {
        local.set(key, { body: shared.body, at: Date.now() });
        return jsonText(shared.body);
      }
      gen = shared.gen;
    } catch (error) {
      console.error('[gala] Bản lưu tạm dùng chung lỗi:', error instanceof Error ? error.message : String(error));
    }
  }
  const res = await handleApi(request, env, url);
  if (!res.ok) return res;
  const body = await res.text();
  local.set(key, { body, at: Date.now() });
  if (local.size > 300) local.delete(local.keys().next().value as string);
  if (stub && gen >= 0) ctx.waitUntil(stub.write(key, body, gen).catch(() => undefined));
  return new Response(body, { status: res.status, headers: res.headers });
}

export { GalaResponseCache };

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      // Sơ đồ công khai và danh sách ở admin được hỏi liên tục, gói Free chỉ cho
      // 10ms CPU mỗi yêu cầu: trả bản lưu tạm thay vì đọc DB mỗi lần.
      const layoutSlug = /^\/api\/gala-events\/([^/]+)\/layout\/?$/.exec(url.pathname)?.[1];
      if (request.method === 'GET' && layoutSlug) {
        return cachedGet(request, env, url, ctx, layoutCache, LAYOUT_CACHE_MS, `layout ${layoutSlug}`);
      }
      // Theo token + URL, nên chỉ đúng người đã được duyệt mới nhận lại bản lưu.
      const token = request.headers.get('authorization') ?? '';
      if (
        request.method === 'GET' &&
        token &&
        /^\/api\/admin\/gala-events\/[^/]+\/(guests|table-reps)\/?$/.test(url.pathname)
      ) {
        const key = `admin ${await sha256(token)} ${url.pathname}${url.search}`;
        return cachedGet(request, env, url, ctx, adminCache, ADMIN_CACHE_MS, key);
      }
      const res = await handleApi(request, env, url);
      // Có thay đổi thì lần hỏi sau đọc lại DB ngay.
      if (request.method !== 'GET') {
        layoutCache.clear();
        adminCache.clear();
        const stub = sharedCache(env);
        if (stub) await stub.clear().catch(() => undefined);
      }
      return res;
    }
    // /thiep/<slug> (và link cũ /dai-hoi-5-12/thiep/<slug> của acta-social):
    // chuyển sang /thiep?ma=<slug> vì trang tĩnh không có tham số động.
    const invitation = /^\/(?:dai-hoi-5-12\/)?thiep\/([^/]+)\/?$/.exec(url.pathname);
    if (invitation) {
      const target = new URL('/thiep', url);
      let slug = invitation[1];
      try {
        slug = decodeURIComponent(slug);
      } catch {
        // Giữ nguyên nếu mã hóa hỏng; trang sẽ báo không tìm thấy thiệp.
      }
      target.searchParams.set('ma', slug);
      return Response.redirect(target.toString(), 302);
    }
    // Link cũ của trang Đại hội trên acta-social.
    if (/^\/dai-hoi-5-12\/?$/.test(url.pathname)) {
      return Response.redirect(new URL(`/${url.search}`, url).toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
