import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { Be_Vietnam_Pro, Great_Vibes, Source_Serif_4 } from 'next/font/google';
import '@/styles/gala-event.css';
import '@/styles/gala-seating.css';

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-gala-sans',
  display: 'swap',
});

// Cùng kiểu chữ với thư mời. Trục opsz giữ nét chắc ở cỡ nhỏ, sắc ở cỡ lớn.
const sourceSerif = Source_Serif_4({
  subsets: ['latin', 'vietnamese'],
  axes: ['opsz'],
  style: ['normal', 'italic'],
  variable: '--font-gala-display',
  display: 'swap',
});

const greatVibes = Great_Vibes({
  subsets: ['latin', 'vietnamese'],
  weight: ['400'],
  variable: '--font-gala-script',
  display: 'swap',
});

/** Metadata chung của các trang khách (trang chủ, thiệp, đăng nhập). */
export const galaMetadata: Metadata = {
  // Ảnh chia sẻ (Zalo, Facebook) cần đường dẫn đầy đủ. Đổi tên miền thì đặt NEXT_PUBLIC_SITE_URL.
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || 'https://gala.acta-gala.workers.dev',
  ),
  title: 'Đại hội ACTA 2026 · 05.12.2026 | Thiệp Mời & Sơ đồ chỗ ngồi',
  description:
    'Trân trọng kính mời Quý vị đến Đại hội ACTA 2026 và Tiệc mừng hành trình 7 năm — 05.12.2026 · Luxury Palace, TP. Hồ Chí Minh.',
  robots: { index: true, follow: true },
  openGraph: {
    title: 'Thư mời Đại hội ACTA 2026 và Tiệc mừng hành trình 7 năm',
    description:
      'Hội tụ – Tôn vinh – Vươn tầm · Thứ Bảy 05.12.2026 · 15:00 – 21:00 · Luxury Palace, TP. Hồ Chí Minh.',
    images: ['/dai-hoi-5-12/hoa-tiet/anh-chia-se.jpg'],
  },
};

/**
 * Khung của các trang khách, thay cho layout `/dai-hoi-5-12` của acta-social:
 * phông chữ, CSS Đại hội và lớp `gala-root` để CSS chỉ áp trong trang này.
 */
export function GalaShell({ children }: { children: ReactNode }) {
  return (
    <div
      className={`gala-root ${beVietnamPro.variable} ${sourceSerif.variable} ${greatVibes.variable}`}
    >
      {children}
    </div>
  );
}
