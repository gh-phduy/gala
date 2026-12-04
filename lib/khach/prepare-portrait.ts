import { convertHeicToJpeg } from '@/lib/khach/heic-converter';

interface JpegOptions {
  /** Cạnh dài tối đa. */
  maxEdge: number;
  /** Cạnh ngắn tối thiểu, khớp ngưỡng của máy chủ. */
  minEdge: number;
  tooSmallMessage: string;
  fileName: string;
}

const JPEG_QUALITY = 0.86;

/**
 * Chuẩn bị ảnh trước khi gửi: LUÔN vẽ lại thành JPEG.
 *
 * Không dùng `compressImage` vì hàm đó có thể trả về tệp gốc (PNG, hoặc JPEG
 * còn EXIF). Máy chủ chỉ nhận JPEG và gỡ EXIF, nên chiều xoay của ảnh phải được
 * vẽ sẵn ở đây, nếu không ảnh chụp dọc sẽ bị nằm ngang.
 */
export function preparePortrait(file: File): Promise<File> {
  // Giữ ảnh dưới ngưỡng 1,15 triệu điểm ảnh; cạnh ngắn khớp GALA_GUEST_PHOTO_MIN_EDGE.
  return prepareJpeg(file, {
    maxEdge: 1000,
    minEdge: 240,
    tooSmallMessage:
      'Ảnh hơi nhỏ, khó nhận ra khuôn mặt. Vui lòng chọn ảnh lớn hơn.',
    fileName: 'chan-dung.jpg',
  });
}

/** Ảnh sản phẩm của gian hàng; cạnh ngắn khớp GALA_STALL_IMAGE_MIN_EDGE. */
export function prepareProductImage(file: File): Promise<File> {
  return prepareJpeg(file, {
    maxEdge: 1600,
    minEdge: 200,
    tooSmallMessage: 'Ảnh hơi nhỏ. Vui lòng chọn ảnh sản phẩm rõ hơn.',
    fileName: 'san-pham.jpg',
  });
}

async function prepareJpeg(file: File, options: JpegOptions): Promise<File> {
  const source = await convertHeicToJpeg(file);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(source);
  } catch {
    throw new Error('Chưa đọc được ảnh này. Vui lòng chọn ảnh khác.');
  }

  try {
    const scale = Math.min(
      1,
      options.maxEdge / Math.max(bitmap.width, bitmap.height),
    );
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    if (Math.min(width, height) < options.minEdge) {
      throw new Error(options.tooSmallMessage);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt chưa xử lý được ảnh này.');
    // Nền trắng cho ảnh PNG trong suốt.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY),
    );
    if (!blob) throw new Error('Trình duyệt chưa xử lý được ảnh này.');
    return new File([blob], options.fileName, { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}

/** Ảnh thư mời gửi cho AI đọc: đủ nét để đọc chữ nhỏ, không quá nặng. */
export function prepareLetterImage(file: File): Promise<File> {
  return prepareJpeg(file, {
    maxEdge: 2000,
    minEdge: 300,
    tooSmallMessage:
      'Ảnh thư hơi nhỏ nên khó đọc chữ. Vui lòng chọn ảnh rõ hơn.',
    fileName: 'thu-moi.jpg',
  });
}
