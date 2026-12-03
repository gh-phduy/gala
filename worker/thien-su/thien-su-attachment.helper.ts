// Chép từ acta-main-server src/thien-su/thien-su-attachment.helper.ts (chỉ phần làm sạch JPEG).
const THIEN_SU_IMAGE_TARGET_LONG_EDGE = 1568;
const THIEN_SU_IMAGE_TARGET_MAX_PIXELS = 1_150_000;

function startsWith(bytes: Uint8Array, sig: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) if (bytes[offset + i] !== sig[i]) return false;
  return true;
}

export type ThienSuJpegReject = 'not_jpeg' | 'unsupported_sof' | 'malformed' | 'not_downscaled';

/** SOF được nhận: baseline (C0), extended sequential (C1), progressive (C2) — đều Huffman, 8 bit. */
const SOF_ACCEPTED: ReadonlySet<number> = new Set([0xc0, 0xc1, 0xc2]);
/** Mọi SOF khác (lossless, hierarchical, arithmetic) — trình duyệt không bao giờ sinh. C4/C8/CC không phải SOF. */
const SOF_REJECTED: ReadonlySet<number> = new Set([0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

/**
 * Làm sạch JPEG bằng JS THUẦN — KHÔNG giải mã điểm ảnh (máy chủ không chạy bộ giải mã gốc nào trên ảnh người dùng).
 * Đi qua từng đoạn marker: bắt buộc SOI … EOI, độ dài đoạn phải khớp; nhận SOF0/1/2; GỠ mọi APP0–APP15 (EXIF, GPS, ICC,
 * XMP…) và COM; giữ nguyên từng byte các đoạn còn lại và dữ liệu quét. Kích thước đọc từ SOF: cạnh dài > 1568 hoặc
 * > 1,15 MP ⇒ `not_downscaled` (trình duyệt luôn thu nhỏ trước khi gửi). Byte sau EOI bị bỏ.
 */
export function sanitizeJpeg(
  input: Uint8Array,
): { jpeg: Uint8Array; width: number; height: number } | { reject: ThienSuJpegReject } {
  const b = input;
  if (!startsWith(b, [0xff, 0xd8, 0xff])) return { reject: 'not_jpeg' };
  const out: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  let width = 0;
  let height = 0;
  let sawSof = false;
  for (;;) {
    if (i >= b.length || b[i] !== 0xff) return { reject: 'malformed' };
    // Byte đệm 0xFF trước marker được phép (B.1.1.2) — bỏ.
    let m = i + 1;
    while (m < b.length && b[m] === 0xff) m++;
    if (m >= b.length) return { reject: 'malformed' };
    const marker = b[m];
    const start = m - 1;
    if (marker === 0xd9) {
      if (!sawSof) return { reject: 'malformed' };
      out.push(b.subarray(start, m + 1));
      break;
    }
    if (marker === 0xd8 || marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      return { reject: 'malformed' };
    }
    if (m + 2 >= b.length) return { reject: 'malformed' };
    const len = (b[m + 1] << 8) | b[m + 2];
    const end = m + 1 + len;
    if (len < 2 || end > b.length) return { reject: 'malformed' };
    if (SOF_REJECTED.has(marker)) return { reject: 'unsupported_sof' };
    if (SOF_ACCEPTED.has(marker)) {
      if (sawSof || len < 8) return { reject: 'malformed' };
      height = (b[m + 4] << 8) | b[m + 5];
      width = (b[m + 6] << 8) | b[m + 7];
      if (width === 0 || height === 0) return { reject: 'malformed' };
      sawSof = true;
    }
    const isApp = marker >= 0xe0 && marker <= 0xef;
    if (!isApp && marker !== 0xfe) out.push(b.subarray(start, end));
    i = end;
    if (marker === 0xda) {
      if (!sawSof) return { reject: 'malformed' };
      // Dữ liệu quét: tới marker kế tiếp (FF theo sau bởi byte ≠ 00 và không phải RSTn).
      let j = i;
      for (;;) {
        if (j + 1 >= b.length) return { reject: 'malformed' };
        if (b[j] === 0xff) {
          const n = b[j + 1];
          if (n === 0x00 || (n >= 0xd0 && n <= 0xd7)) {
            j += 2;
            continue;
          }
          if (n === 0xff) {
            j += 1;
            continue;
          }
          break;
        }
        j++;
      }
      out.push(b.subarray(i, j));
      i = j;
    }
  }
  if (Math.max(width, height) > THIEN_SU_IMAGE_TARGET_LONG_EDGE || width * height > THIEN_SU_IMAGE_TARGET_MAX_PIXELS) {
    return { reject: 'not_downscaled' };
  }
  let total = 0;
  for (const part of out) total += part.length;
  const jpeg = new Uint8Array(total);
  let o = 0;
  for (const part of out) {
    jpeg.set(part, o);
    o += part.length;
  }
  return { jpeg, width, height };
}
