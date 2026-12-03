import type { NextConfig } from 'next';

// Xuất trang tĩnh vào `out/` để Cloudflare phục vụ thẳng, không cần máy chủ Node.
const nextConfig: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  poweredByHeader: false,
};

export default nextConfig;
