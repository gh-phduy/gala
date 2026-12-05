import { DurableObject } from 'cloudflare:workers';

/**
 * Bản lưu tạm dùng chung cho mọi isolate (một Durable Object duy nhất).
 *
 * Gói Free chỉ cho 10ms CPU mỗi yêu cầu, và mỗi lần đọc DB qua Prisma tốn hơn thế:
 * sơ đồ và danh sách khách được hỏi liên tục nên chỉ đọc DB một lần sau mỗi thay
 * đổi, các lần sau lấy chuỗi JSON có sẵn ở đây (gần như không tốn CPU).
 *
 * `gen` tăng mỗi khi có thay đổi: bản tính từ trước khi đổi sẽ không được lưu đè.
 */
export class GalaResponseCache extends DurableObject {
  private entries = new Map<string, { body: string; at: number }>();
  private gen = 0;

  async read(key: string, maxAgeMs: number): Promise<{ body: string | null; gen: number }> {
    const hit = this.entries.get(key);
    if (hit && Date.now() - hit.at < maxAgeMs) return { body: hit.body, gen: this.gen };
    return { body: null, gen: this.gen };
  }

  async write(key: string, body: string, gen: number): Promise<void> {
    if (gen !== this.gen) return;
    this.entries.set(key, { body, at: Date.now() });
    if (this.entries.size > 300) {
      this.entries.delete(this.entries.keys().next().value as string);
    }
  }

  async clear(): Promise<void> {
    this.gen += 1;
    this.entries.clear();
  }
}
