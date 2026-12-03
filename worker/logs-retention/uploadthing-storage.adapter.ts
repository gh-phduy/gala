import { randomUUID } from 'crypto';
import type { PrismaClient } from '../generated/prisma/client';
import type { ArchiveUploadResult } from './archive-storage.adapter';

/** Đường dẫn công khai của ảnh lưu trong bảng `gala_photos`, do Worker phục vụ. */
export const GALA_PHOTO_PATH = '/api/photos/';

/**
 * Thay kho ảnh UploadThing/R2 của ACTA: ảnh khách (đã thu nhỏ, đã gỡ EXIF) và
 * ảnh gian hàng lưu thẳng vào Postgres. Mỗi ảnh vài trăm KB nên vẫn nhẹ.
 */
export class UploadthingStorageAdapter {
  constructor(private readonly prisma: PrismaClient) {}

  async upload(
    buffer: Uint8Array,
    _fileName: string,
    contentType: string,
  ): Promise<ArchiveUploadResult> {
    const id = randomUUID();
    await this.prisma.galaPhoto.create({
      data: {
        id,
        contentType,
        data: Buffer.from(buffer),
        size: buffer.length,
      },
    });
    return {
      fileKey: id,
      fileUrl: `${GALA_PHOTO_PATH}${id}`,
      fileSizeBytes: buffer.length,
    };
  }

  async delete(fileKey: string): Promise<void> {
    await this.prisma.galaPhoto.deleteMany({ where: { id: fileKey } });
  }
}
