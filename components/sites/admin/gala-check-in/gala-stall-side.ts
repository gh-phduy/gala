/**
 * Nhãn nhóm gian hàng. Trên mặt bằng Cattleya, dãy A nằm ở tường trái, nửa trái
 * tường cuối và sảnh đón; dãy B ở tường phải, nửa phải tường cuối và sảnh đón
 * (xem lib/gala-venue.ts), nên không gọi là "cánh trái/phải" nữa.
 */
export const galaStallSideLabel = (side: string) =>
  side === 'left' ? 'Dãy A' : 'Dãy B';

/**
 * Tên hiện cho một gian đã có chủ. Super admin có thể thêm gian chưa có tên
 * doanh nghiệp: khi đó dùng tên người đại diện, không có nữa thì "Gian A01".
 * Chỉ để hiển thị; gửi lên máy chủ thì vẫn dùng `company` gốc.
 */
export const galaStallName = (stall: {
  code: string;
  company: string;
  contactName?: string;
}) => stall.company || stall.contactName || `Gian ${stall.code}`;
