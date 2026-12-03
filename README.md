# Đại hội ACTA 2026

Web Đại hội tách khỏi hệ thống ACTA, gồm hai phần:

- **Trang khách** (`/`): thư mời, sơ đồ 40 bàn và 40 gian hàng. Khách ngoài ACTA giữ chỗ bằng họ tên, số điện thoại và ảnh. Hội viên đăng nhập tài khoản ACTA rồi giữ chỗ một chạm. Doanh nghiệp đăng ký gian hàng. Mỗi khách có thiệp riêng ở `/thiep/<mã>`.
- **Trang quản lý** (`/admin`): soát vé, tìm khách, sơ đồ bàn và gian hàng. Chỉ Super admin ACTA vào được.

Tất cả chạy trên một Cloudflare Worker:

- `out/`: trang tĩnh do Next xuất ra.
- `worker/`: API `/api/*`.
- Dữ liệu nằm trong schema `gala` của Supabase (project `letter`, dùng chung với app tạo thiệp nhưng tách schema).

## Đăng nhập

Web không có tài khoản riêng. Mọi token đều do `api.acta.vn` kiểm (`GET /auth/current-user`), rồi hồ sơ được chép vào bảng `gala.gala_acta_users`.

- **Hội viên:** trang `/dang-nhap` gọi `POST https://api.acta.vn/auth/login`. Token chỉ lưu trên máy (`localStorage`).
- **Super admin:**
  1. Mở `admin.acta.vn` bằng tài khoản Super admin.
  2. Vào `admin.acta.vn/api/auth/session` và copy giá trị `accessToken`.
  3. Dán vào `/admin`.

  Worker chỉ cho qua khi `role === 'admin'`.
- **Tìm hội viên để gán chỗ:** Worker gọi `GET /users?searchTerm=` của ACTA bằng token của Super admin.

## Dữ liệu

- `supabase/*.sql`: tạo schema `gala`. Chạy lại không đổi gì. Đã áp lên Supabase.
- `prisma/schema.prisma`: mô hình cho Worker (Prisma 6, `@prisma/adapter-pg`).
- **Ảnh khách và ảnh gian hàng** tải lên web này nằm trong bảng `gala_photos` và được phục vụ ở `/api/photos/<id>`. Ảnh lấy từ web cũ vẫn trỏ về `daihoi.apps.actapilot.com`.
- **Nạp dữ liệu ban đầu:** Super admin vào `/admin` → Sơ đồ bàn → "Lấy chỗ ngồi từ web Đại hội", xem trước rồi áp dụng.

## Mã nguồn

- `app/`, `components/khach/`, `lib/khach/`, `hooks/khach/`, `styles/`: trang khách, chép từ acta-social `/dai-hoi-5-12`.
- `app/admin/`, `components/sites/admin/gala-check-in/`, `hooks/queries/admin/gala-check-in/`: trang quản lý, chép từ acta-admin `/gala-check-in`.
- `worker/gala/`: module `gala-event` của acta-main-server, chép gần như nguyên bản. Phần khác bản gốc:
  - `worker/shims/nest-common.ts` thay NestJS: `Injectable`, `Logger` và các lỗi HTTP, cùng dạng thân lỗi.
  - Bảng `users` của ACTA được thay bằng `ActaUser` (`gala_acta_users`).
  - Kho ảnh R2 được thay bằng `gala_photos`.
  - Bỏ Turnstile. Thay bằng giới hạn số lần gửi theo IP.
- `worker/index.ts`: định tuyến giống controller cũ, kiểm dữ liệu bằng class-validator như ValidationPipe của server.

## Chạy ở máy

```bash
npm install
npm run build                 # prisma generate + next build → out/
# .dev.vars (không commit):
#   DATABASE_URL="postgresql://…"      Postgres có schema gala (chạy supabase/*.sql)
#   ACTA_API_URL="https://api.acta.vn" (hoặc máy chủ ACTA giả để thử)
npx wrangler dev              # trang + API ở http://localhost:8787
npm run typecheck             # Next và Worker
```

## Deploy

```bash
npx wrangler secret put DATABASE_URL   # một lần: chuỗi kết nối Supabase
npm run deploy                          # build rồi wrangler deploy
```

Lấy `DATABASE_URL` ở Supabase: project `letter` → Connect → **Session pooler** (URI, cổng 5432), rồi thay `[YOUR-PASSWORD]` bằng mật khẩu database. Không commit chuỗi này.
