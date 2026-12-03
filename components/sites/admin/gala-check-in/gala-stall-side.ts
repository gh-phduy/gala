/**
 * Nhãn nhóm gian hàng. Trên mặt bằng Cattleya, dãy A nằm ở tường trái, nửa trái
 * tường cuối và sảnh đón; dãy B ở tường phải, nửa phải tường cuối và sảnh đón
 * (xem lib/gala-venue.ts), nên không gọi là "cánh trái/phải" nữa.
 */
export const galaStallSideLabel = (side: string) =>
  side === 'left' ? 'Dãy A' : 'Dãy B';
