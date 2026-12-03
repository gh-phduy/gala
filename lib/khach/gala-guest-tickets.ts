/**
 * Thiệp của khách ngoài ACTA, lưu ngay trên máy đã giữ chỗ.
 *
 * Khách không có tài khoản để đăng nhập mở lại thiệp, còn link thiệp công khai
 * cố ý không có SĐT. Giữ mã thiệp và SĐT ở đây thì chính máy này mở lại được
 * thiệp đủ số để soát vé, mà link chia sẻ vẫn không lộ số.
 */
export interface GalaGuestTicket {
  slug: string;
  phoneNumber: string;
}

const STORAGE_KEY = 'acta-gala-guest-tickets';
const MAX_TICKETS = 10;

function isTicket(value: unknown): value is GalaGuestTicket {
  if (typeof value !== 'object' || value === null) return false;
  const ticket = value as Partial<GalaGuestTicket>;
  return (
    typeof ticket.slug === 'string' && typeof ticket.phoneNumber === 'string'
  );
}

/** Thiệp mới giữ đứng trước. Trình duyệt chặn bộ nhớ thì coi như chưa có. */
export function readGalaGuestTickets(): GalaGuestTicket[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter(isTicket) : [];
  } catch {
    return [];
  }
}

function writeTickets(tickets: GalaGuestTicket[]): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(tickets.slice(0, MAX_TICKETS)),
    );
  } catch {
    // Không lưu được thì khách vẫn có thiệp đang mở để tải về.
  }
}

export function saveGalaGuestTicket(ticket: GalaGuestTicket): void {
  writeTickets([
    ticket,
    ...readGalaGuestTickets().filter((t) => t.slug !== ticket.slug),
  ]);
}

export function removeGalaGuestTicket(slug: string): void {
  writeTickets(readGalaGuestTickets().filter((t) => t.slug !== slug));
}
