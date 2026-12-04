export interface GalaEventSummary {
  slug: string;
  title: string;
  community: string;
  theme: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  venueShort: string;
  address: string;
  /** Super admin tắt thì chọn ghế xong chỉ báo đã giữ chỗ, không mở thư mời. */
  invitationEnabled: boolean;
}

export interface GalaLayoutSeat {
  id: string;
  no: number;
  tableNo: number;
  registered: boolean;
  checkedIn?: boolean;
  checkedInAt?: string | null;
  name: string;
  company: string;
  jobTitle: string;
  /** "Khách mời của …". */
  invitedBy?: string;
  /** Ghế trống đang giữ cho người đại diện này. */
  heldFor?: string;
  actaCode: string;
  province: string;
  photoKey: string;
  photoUrl: string;
}

/** Đại diện bàn do Ban tổ chức điền. */
export interface GalaTableRep {
  name: string;
  jobTitle: string;
  company: string;
  actaCode?: string;
  photoUrl?: string;
  /** Ghi chú bàn, hiện khi rê chuột vào bàn. */
  label?: string;
  /** Ghế của đại diện nếu họ ngồi tại bàn này. */
  seatId: string | null;
}

export interface GalaLayoutTable {
  no: number;
  seats: GalaLayoutSeat[];
  rep?: GalaTableRep | null;
}

export interface GalaStallImage {
  id: string;
  key: string;
  url: string;
}

export interface GalaLayoutStall {
  id: string;
  code: string;
  side: 'left' | 'right' | string;
  position: number;
  registered: boolean;
  company: string;
  contactName: string;
  website: string;
  description: string;
  images: GalaStallImage[];
}

export interface GalaStats {
  totalSeats: number;
  taken: number;
  free: number;
  checkedIn?: number;
  totalTables: number;
  fullTables: number;
  percent: number;
  totalStalls: number;
  registeredStalls: number;
  freeStalls: number;
}

export interface GalaCurrentGuest {
  id: string;
  fullName: string;
  referenceId: string;
  phoneNumber?: string;
  avatarUrl: string;
  province: string;
}

export interface GalaInvitationView {
  id: string;
  slug: string;
  ticketCode: string;
  qrToken: string;
  fullName: string;
  gender?: string | null;
  actaCode: string;
  phoneNumber?: string;
  rsvpStatus: string;
  openedAt: string | null;
  openCount: number;
  createdAt: string;
  seat: {
    id: string;
    tableNo: number;
    seatNo: number;
    photoUrl: string;
    province: string;
  } | null;
  event: GalaEventSummary;
}

export interface GalaLayoutResponse {
  event: GalaEventSummary;
  tables: GalaLayoutTable[];
  stalls: GalaLayoutStall[];
  stats: GalaStats;
  provinces: string[];
  currentGuest: GalaCurrentGuest | null;
  myInvitation: GalaInvitationView | null;
}

export interface ConfirmGalaSeatPayload {
  seatId: string;
}

/** Khách chưa có tài khoản ACTA giữ chỗ. */
export interface BookGalaGuestSeatPayload {
  seatId: string;
  fullName: string;
  phoneNumber: string;
  photo: File;
}

/** Doanh nghiệp đăng ký gian trống; gửi dạng multipart kèm ảnh sản phẩm. */
export interface RegisterGalaStallPayload {
  stallId: string;
  company: string;
  contactName: string;
  phoneNumber: string;
  email: string;
  website: string;
  description: string;
  images: File[];
}
