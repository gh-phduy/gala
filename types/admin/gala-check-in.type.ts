export interface GalaAdminGuest {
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
  registeredAt: string | null;
  checkedIn: boolean;
  checkedInAt: string | null;
  checkedInByName: string | null;
}

export interface GalaAdminCheckInStats {
  totalSeats: number;
  registered: number;
  checkedIn: number;
  pendingCheckIn: number;
}

export interface LookupGalaPhoneResponse {
  /** Một SĐT có thể ứng với nhiều ghế; rỗng khi không có khách nào khớp. */
  guests: GalaAdminGuest[];
}

export interface ConfirmGalaCheckInPayload {
  seatId: string;
  /** Bắt buộc khi hệ thống có SĐT của khách; backend đối chiếu lại. */
  phoneNumber?: string;
  guestKey?: string;
}

export type UndoGalaCheckInPayload = Pick<
  GalaAdminGuest,
  'seatId' | 'guestKey'
>;

export type ReleaseGalaSeatPayload = UndoGalaCheckInPayload;

export interface ChangeGalaSeatPayload extends ReleaseGalaSeatPayload {
  toSeatId: string;
  /** Có giá trị thì hoán đổi với đúng khách này; bỏ trống thì ghế đích phải trống. */
  toGuestKey?: string;
}

/** Ghế Super admin chọn để chuyển tới; có `guest` nghĩa là hoán đổi. */
export interface GalaSeatTarget {
  seatId: string;
  tableNo: number;
  seatNo: number;
  guest: GalaAdminGuest | null;
}

export interface GalaSeatSyncSeat {
  seatId: string;
  tableNo: number;
  seatNo: number;
  fullName: string;
}

export interface GalaSeatSyncNewGuest extends GalaSeatSyncSeat {
  actaCode: string;
  photoUrl: string;
  hasPhone: boolean;
  /** Có thể là cùng một người đã có chỗ; mặc định không thêm. */
  possibleDuplicate: GalaSeatSyncSeat | null;
}

export type GalaSeatSyncField =
  | 'company'
  | 'jobTitle'
  | 'actaCode'
  | 'province'
  | 'photoKey'
  | 'phone'
  | 'email'
  | 'userId';

export type GalaSeatSyncReviewReason =
  | 'SEAT_TAKEN'
  | 'ALREADY_SEATED'
  | 'REMOVED_AT_SOURCE'
  | 'ACCOUNT_NAME_MISMATCH';

export interface GalaSeatSyncReview extends GalaSeatSyncSeat {
  reason: GalaSeatSyncReviewReason;
  other: GalaSeatSyncSeat | null;
  accountName: string | null;
}

/** Những gì sẽ ghi nếu đồng bộ; lúc này máy chủ chưa ghi gì. */
export type GalaStallSyncField =
  'contactName' | 'website' | 'description' | 'images';

export interface GalaStallSyncStall {
  stallId: string;
  code: string;
  company: string;
}

/** Gian hàng trong bản xem trước. Tên doanh nghiệp vốn hiện công khai trên sơ đồ. */
export interface GalaStallSyncPreview {
  newCount: number;
  claims: Array<GalaStallSyncStall & { imageCount: number }>;
  updates: Array<GalaStallSyncStall & { fields: GalaStallSyncField[] }>;
  reviews: Array<
    GalaStallSyncStall & {
      reason: 'STALL_TAKEN' | 'STALL_REMOVED_AT_SOURCE';
      sourceCompany: string | null;
    }
  >;
  unchanged: number;
}

export interface GalaSeatSyncPreview {
  previewKey: string;
  source: {
    totalSeats: number;
    registered: number;
    totalStalls: number;
    registeredStalls: number;
  };
  newTables: number[];
  newSeatCount: number;
  newGuests: GalaSeatSyncNewGuest[];
  updates: Array<GalaSeatSyncSeat & { fields: GalaSeatSyncField[] }>;
  reviews: GalaSeatSyncReview[];
  unchanged: number;
  withoutPhone: number;
  stalls: GalaStallSyncPreview;
}

export interface ApplyGalaSeatSyncPayload {
  previewKey: string;
  newGuestSeatIds: string[];
}

export interface ApplyGalaSeatSyncResponse {
  addedSeats: number;
  addedGuests: number;
  updated: number;
  addedStalls: number;
  claimedStalls: number;
  updatedStalls: number;
}

export interface ConfirmGalaCheckInResponse {
  guest: GalaAdminGuest;
  stats: GalaAdminCheckInStats;
}

export interface AdminGalaGuestsResponse {
  stats: GalaAdminCheckInStats;
  guests: GalaAdminGuest[];
}

export interface AdminGalaGuestsQuery {
  q?: string;
  status?: 'all' | 'checked_in' | 'pending';
}

export interface GalaPublicLayoutSeat {
  id: string;
  no: number;
  tableNo: number;
  registered: boolean;
  checkedIn?: boolean;
  checkedInAt?: string | null;
  name: string;
  actaCode: string;
  photoUrl: string;
  company?: string;
  jobTitle?: string;
  invitedBy?: string;
  /** Ghế trống đang giữ cho người đại diện này. */
  heldFor?: string;
}

/** Các ô AI đọc được trên ảnh thư mời; ô không có trên thư thì rỗng. */
export interface GalaLetterReading {
  honorific: string;
  fullName: string;
  jobTitle: string;
  company: string;
  invitedBy: string;
}

export interface UpdateGalaGuestInfoPayload {
  seatId: string;
  guestKey: string;
  invitedBy?: string;
  jobTitle?: string;
  company?: string;
}

/** Phần công khai của đại diện bàn (không có SĐT, ghi chú). */
export interface GalaPublicTableRep {
  name: string;
  jobTitle: string;
  company: string;
  actaCode: string;
  photoUrl: string;
  /** Ghi chú bàn công khai, hiện khi rê chuột vào bàn. */
  label: string;
  /** Ghế của đại diện nếu họ vẫn ngồi tại bàn; null khi không gắn ghế. */
  seatId: string | null;
}

export interface GalaPublicLayoutTable {
  no: number;
  seats: GalaPublicLayoutSeat[];
  rep: GalaPublicTableRep | null;
}

/** Đại diện bàn đầy đủ cho Ban tổ chức. */
export interface GalaAdminTableRep extends Omit<GalaPublicTableRep, 'seatId'> {
  tableNo: number;
  phone: string;
  note: string;
  seatId: string | null;
  userId: string | null;
  updatedByName: string | null;
  updatedAt: string;
}

/** Họ tên để trống là xóa đại diện của bàn. */
export interface SaveGalaTableRepPayload {
  tableNo: number;
  name: string;
  jobTitle: string;
  company: string;
  phone: string;
  note: string;
  /** Ghi chú bàn công khai. */
  label: string;
  /** Ghế của khách được chọn (bàn nào cũng được). */
  seatId?: string;
  /** Thành viên ACTA tìm theo mã VN. */
  userId?: string;
  actaCode?: string;
  /** Toàn bộ ghế trống giữ cho đại diện, ngăn bằng dấu phẩy; không gửi thì không đổi. */
  heldSeatIds?: string;
}

export interface GalaPublicLayoutResponse {
  /** Chỉ các trường admin dùng. */
  event: { slug: string; invitationEnabled: boolean };
  tables: GalaPublicLayoutTable[];
  stats: {
    totalSeats: number;
    taken: number;
    free: number;
    checkedIn?: number;
    totalTables: number;
  };
}

/** Thành viên ACTA tìm theo mã VN hoặc tên, để Super admin gán vào ghế trống. */
export interface GalaMemberOption {
  userId: string;
  fullName: string;
  actaCode: string;
  company: string;
  province: string;
  photoUrl: string;
  /** 3 số cuối SĐT, để phân biệt người trùng tên. */
  phoneTail: string;
  /** Ghế thành viên đang giữ; có thì không gán thêm được. */
  seat: { seatId: string; tableNo: number; seatNo: number } | null;
}

export interface AssignGalaMemberPayload {
  seatId: string;
  userId: string;
}

/** Gian hàng cho Ban tổ chức, kèm liên hệ (sơ đồ công khai không có SĐT, email). */
export interface GalaAdminStall {
  stallId: string;
  code: string;
  side: 'left' | 'right' | string;
  position: number;
  registered: boolean;
  company: string;
  contactName: string;
  phone: string;
  email: string;
  website: string;
  description: string;
  registeredAt: string | null;
  images: Array<{ id: string; url: string }>;
}

export interface ReleaseGalaStallPayload {
  stallId: string;
  /** Doanh nghiệp đang xem; gian đã đổi doanh nghiệp thì máy chủ không xóa. */
  company: string;
}

/** Chuyển doanh nghiệp sang gian khác; có `toCompany` là hoán đổi với gian đó. */
export interface ChangeGalaStallPayload {
  stallId: string;
  company: string;
  toStallId: string;
  /** Doanh nghiệp đang ở gian đích admin đã thấy; bỏ trống khi gian đích trống. */
  toCompany?: string;
}

export interface ChangeGalaStallResult {
  stallId: string;
  toStallId: string;
  swapped: boolean;
}
