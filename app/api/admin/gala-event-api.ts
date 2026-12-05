import type { AuthUser } from '@/lib/auth';
import api from '..';
import { APIRouters } from '../APIRouters';
import type {
  AdminGalaGuestsQuery,
  AdminGalaGuestsResponse,
  ApplyGalaSeatSyncPayload,
  ApplyGalaSeatSyncResponse,
  AssignGalaMemberPayload,
  ChangeGalaSeatPayload,
  ChangeGalaStallPayload,
  ChangeGalaStallResult,
  ConfirmGalaCheckInPayload,
  ConfirmGalaCheckInResponse,
  GalaAdminGuest,
  GalaAdminStall,
  GalaMemberOption,
  GalaPublicLayoutResponse,
  GalaSeatSyncPreview,
  LookupGalaPhoneResponse,
  ReleaseGalaSeatPayload,
  ReleaseGalaStallPayload,
  GalaAdminTableRep,
  GalaLetterReading,
  UpdateGalaGuestInfoPayload,
  SaveGalaTableRepPayload,
  UndoGalaCheckInPayload,
} from '@/types/admin/gala-check-in.type';

export const GALA_DEFAULT_SLUG = 'dai-hoi-5-12';

/** Máy chủ chờ web Đại hội tối đa 15 giây rồi mới ghi, nên phải chờ lâu hơn mặc định. */
const SEAT_SYNC_TIMEOUT_MS = 50_000;
/** AI đọc ảnh thư có thể mất tới vài chục giây. */
const LETTER_TIMEOUT_MS = 60_000;

export class AdminGalaEventApi {
  constructor(
    private tokens?: {
      accessToken?: string;
      refreshToken?: string;
      user?: AuthUser;
    },
  ) {}

  async lookupPhone(
    phoneNumber: string,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<LookupGalaPhoneResponse> {
    const res = await api.post<LookupGalaPhoneResponse>(
      APIRouters.admin_gala_event.lookupPhone(slug),
      { data: { phoneNumber }, ...this.tokens },
    );
    return res.data;
  }

  async getGuest(
    seatId: string,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ guest: GalaAdminGuest }> {
    const res = await api.get<{ guest: GalaAdminGuest }>(
      APIRouters.admin_gala_event.guest(slug, seatId),
      { ...this.tokens },
    );
    return res.data;
  }

  async confirmCheckIn(
    payload: ConfirmGalaCheckInPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<ConfirmGalaCheckInResponse> {
    const res = await api.post<ConfirmGalaCheckInResponse>(
      APIRouters.admin_gala_event.confirmCheckIn(slug),
      { data: payload, ...this.tokens },
    );
    return res.data;
  }

  async undoCheckIn(
    payload: UndoGalaCheckInPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<ConfirmGalaCheckInResponse> {
    const res = await api.post<ConfirmGalaCheckInResponse>(
      APIRouters.admin_gala_event.undoCheckIn(slug),
      { data: payload, ...this.tokens },
    );
    return res.data;
  }

  /** Chỉ Super admin; máy chủ kiểm lại vai trò. */
  async changeSeat(
    payload: ChangeGalaSeatPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ guest: GalaAdminGuest }> {
    const res = await api.post<{ guest: GalaAdminGuest }>(
      APIRouters.admin_gala_event.changeSeat(slug),
      { data: payload, ...this.tokens },
    );
    return res.data;
  }

  /** Chỉ Super admin. Xóa hết khách của bàn; khách đã có mặt được giữ lại. */
  async clearTable(
    tableNo: number,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ cleared: number; keptCheckedIn: number }> {
    const res = await api.post<{ cleared: number; keptCheckedIn: number }>(
      APIRouters.admin_gala_event.clearTable(slug),
      { data: { tableNo }, ...this.tokens },
    );
    return res.data;
  }

  /** Chỉ Super admin; máy chủ kiểm lại vai trò. */
  async releaseSeat(
    payload: ReleaseGalaSeatPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ seatId: string }> {
    const res = await api.post<{ seatId: string }>(
      APIRouters.admin_gala_event.releaseSeat(slug),
      { data: payload, ...this.tokens },
    );
    return res.data;
  }

  /** Gian hàng kèm liên hệ để Ban tổ chức gọi doanh nghiệp. */
  async listStalls(
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ stalls: GalaAdminStall[] }> {
    const res = await api.get<{ stalls: GalaAdminStall[] }>(
      APIRouters.admin_gala_event.stalls(slug),
      { ...this.tokens },
    );
    return res.data;
  }

  /** Chỉ Super admin. Chuyển hoặc hoán đổi gian của doanh nghiệp. */
  async changeStall(
    payload: ChangeGalaStallPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<ChangeGalaStallResult> {
    const res = await api.post<ChangeGalaStallResult>(
      APIRouters.admin_gala_event.changeStall(slug),
      { data: payload, ...this.tokens },
    );
    return res.data;
  }

  /** Chỉ Super admin. Thêm doanh nghiệp vào gian trống; ảnh sản phẩm tùy chọn. */
  async registerStall(
    form: FormData,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ stallId: string; code: string }> {
    const res = await api.post<{ stallId: string; code: string }>(
      APIRouters.admin_gala_event.registerStall(slug),
      // Máy chủ còn phải lưu tối đa 8 ảnh.
      { data: form, ...this.tokens, timeout: 90_000 },
    );
    return res.data;
  }

  /** Chỉ Super admin. Sửa thông tin, gỡ hoặc thêm ảnh cho gian đã có doanh nghiệp. */
  async updateStall(
    form: FormData,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ stallId: string; code: string }> {
    const res = await api.post<{ stallId: string; code: string }>(
      APIRouters.admin_gala_event.updateStall(slug),
      { data: form, ...this.tokens, timeout: 90_000 },
    );
    return res.data;
  }

  /** Chỉ Super admin; gian trống lại để doanh nghiệp khác đăng ký. */
  async releaseStall(
    payload: ReleaseGalaStallPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ stallId: string }> {
    const res = await api.post<{ stallId: string }>(
      APIRouters.admin_gala_event.releaseStall(slug),
      { data: payload, ...this.tokens },
    );
    return res.data;
  }

  /** Chỉ Super admin. Bật/tắt thư mời trên web Đại hội. */
  async setInvitationEnabled(
    enabled: boolean,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ invitationEnabled: boolean }> {
    const res = await api.post<{ invitationEnabled: boolean }>(
      APIRouters.admin_gala_event.invitationEnabled(slug),
      { data: { enabled }, ...this.tokens },
    );
    return res.data;
  }

  /** Chỉ Super admin. Tìm thành viên theo mã VN hoặc tên. */
  async searchMembers(
    query: string,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ members: GalaMemberOption[] }> {
    const res = await api.post<{ members: GalaMemberOption[] }>(
      APIRouters.admin_gala_event.memberSearch(slug),
      { data: { query }, ...this.tokens },
    );
    return res.data;
  }

  /** Chỉ Super admin. Ghế phải đang trống, thành viên chưa có ghế nào. */
  async assignMember(
    payload: AssignGalaMemberPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ guest: GalaAdminGuest }> {
    const res = await api.post<{ guest: GalaAdminGuest }>(
      APIRouters.admin_gala_event.assignMember(slug),
      { data: payload, ...this.tokens },
    );
    return res.data;
  }

  /** Chỉ Super admin. Máy chủ tải dữ liệu web Đại hội và so sánh, chưa ghi gì. */
  async previewSeatSync(
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<GalaSeatSyncPreview> {
    const res = await api.post<GalaSeatSyncPreview>(
      APIRouters.admin_gala_event.seatSyncPreview(slug),
      { data: {}, ...this.tokens, timeout: SEAT_SYNC_TIMEOUT_MS },
    );
    return res.data;
  }

  /** Chỉ Super admin. Máy chủ chỉ ghi nếu dữ liệu vẫn giống bản xem trước. */
  async applySeatSync(
    payload: ApplyGalaSeatSyncPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<ApplyGalaSeatSyncResponse> {
    const res = await api.post<ApplyGalaSeatSyncResponse>(
      APIRouters.admin_gala_event.seatSyncApply(slug),
      { data: payload, ...this.tokens, timeout: SEAT_SYNC_TIMEOUT_MS },
    );
    return res.data;
  }

  async listGuests(
    query: AdminGalaGuestsQuery,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<AdminGalaGuestsResponse> {
    const res = await api.get<AdminGalaGuestsResponse>(
      APIRouters.admin_gala_event.guests(slug),
      {
        ...this.tokens,
        params: query as Record<string, unknown>,
      },
    );
    return res.data;
  }

  /** Chỉ Super admin. AI đọc ảnh thư mời, không lưu gì. */
  async readLetter(
    letter: File,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ letter: GalaLetterReading }> {
    const form = new FormData();
    form.append('letter', letter);
    const res = await api.post<{ letter: GalaLetterReading }>(
      APIRouters.admin_gala_event.readLetter(slug),
      { data: form, ...this.tokens, timeout: LETTER_TIMEOUT_MS },
    );
    return res.data;
  }

  /** Chỉ Super admin. Tạo chỗ cho khách ngoài ACTA từ thư mời. */
  async createGuest(
    form: FormData,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ guest: GalaAdminGuest }> {
    const res = await api.post<{ guest: GalaAdminGuest }>(
      APIRouters.admin_gala_event.createGuest(slug),
      { data: form, ...this.tokens },
    );
    return res.data;
  }

  /**
   * Chỉ Super admin. Khách có mã VN chưa có SĐT: lấy từ ACTA. Có seatId thì chỉ
   * khách đó (trả kèm khách); không có thì một lượt tối đa 15 khách.
   */
  async fillActaPhones(
    seatId?: string,
    slug: string = GALA_DEFAULT_SLUG,
    skip = 0,
  ): Promise<{
    checked: number;
    found: number;
    remaining: number;
    guest?: GalaAdminGuest;
  }> {
    const res = await api.post<{
      checked: number;
      found: number;
      remaining: number;
      guest?: GalaAdminGuest;
    }>(APIRouters.admin_gala_event.actaPhones(slug), {
      data: seatId ? { seatId } : { skip },
      ...this.tokens,
      timeout: 90_000,
    });
    return res.data;
  }

  /** Chỉ Super admin. Bổ sung "khách mời của …" cho khách đã có chỗ. */
  async updateGuestInfo(
    payload: UpdateGalaGuestInfoPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ guest: GalaAdminGuest }> {
    const res = await api.post<{ guest: GalaAdminGuest }>(
      APIRouters.admin_gala_event.updateGuestInfo(slug),
      { data: payload, ...this.tokens },
    );
    return res.data;
  }

  /** Đại diện các bàn kèm SĐT, ghi chú. */
  async listTableReps(
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ reps: GalaAdminTableRep[] }> {
    const res = await api.get<{ reps: GalaAdminTableRep[] }>(
      APIRouters.admin_gala_event.tableReps(slug),
      { ...this.tokens },
    );
    return res.data;
  }

  /** Chỉ Super admin. Họ tên để trống là xóa đại diện. */
  async saveTableRep(
    payload: SaveGalaTableRepPayload,
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<{ rep: GalaAdminTableRep | null }> {
    const res = await api.post<{ rep: GalaAdminTableRep | null }>(
      APIRouters.admin_gala_event.tableReps(slug),
      { data: payload, ...this.tokens },
    );
    return res.data;
  }

  async getFloorplanLayout(
    slug: string = GALA_DEFAULT_SLUG,
  ): Promise<GalaPublicLayoutResponse> {
    const res = await api.get<GalaPublicLayoutResponse>(
      APIRouters.admin_gala_event.publicLayout(slug),
      { ...this.tokens },
    );
    return res.data;
  }
}

export function createAdminGalaEventApi(tokens?: {
  accessToken?: string;
  refreshToken?: string;
  user?: AuthUser;
}) {
  return new AdminGalaEventApi(tokens);
}
