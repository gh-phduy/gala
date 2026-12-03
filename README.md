# Soát vé Đại hội ACTA

Trang dành cho Ban tổ chức Đại hội ACTA: soát vé theo số điện thoại trên thiệp, tìm khách, sơ đồ bàn và gian hàng. Super admin còn được đổi chỗ, xóa chỗ, đổi gian và lấy chỗ ngồi từ web Đại hội.

Đây là bản tách riêng của trang `/gala-check-in` trong acta-admin. App chỉ là giao diện tĩnh, gọi thẳng API admin của server ACTA bằng token dán vào. Server tự kiểm quyền ở mọi lần gọi.

## Đăng nhập bằng token

1. Mở trang admin ACTA đã đăng nhập trên Chrome.
2. Vào `<địa chỉ admin>/api/auth/session`, rồi copy giá trị `accessToken`.
3. Trên app, điền địa chỉ API của server ACTA và dán token, rồi bấm **Vào trang soát vé**.

App chấp nhận cả khi dán nguyên dòng `"accessToken":"…",` hoặc có chữ `Bearer` ở đầu.

Token và địa chỉ API chỉ lưu trong `localStorage` của máy đang dùng, không nằm trong mã nguồn hay bản build. Dùng xong thì bấm **Xóa token**.

Khi server trả `401` (token hết hạn hoặc tài khoản bị khóa), app tự xóa token và quay về ô dán.

> Token admin có hạn dài và mang toàn bộ quyền của tài khoản. Không gửi token qua chat công khai và không đưa vào biến môi trường `NEXT_PUBLIC_*`.

## Chạy thử

```bash
npm install
npm run dev        # http://localhost:3005
npm run typecheck
npm run build      # xuất trang tĩnh vào out/
```

## Deploy lên Cloudflare Workers

`wrangler.jsonc` phục vụ thư mục `out/` dưới dạng static assets, không cần Node trên máy chủ.

Nếu nối repo GitHub trong Cloudflare (Workers & Pages → Create → Import a repository):

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

Hoặc deploy từ máy đã `wrangler login`: `npm run deploy`.

Server ACTA phải cho domain của app gọi tới (CORS). Hiện server để `origin: true` nên không cần sửa gì.

## Giữ đồng bộ với acta-admin

Các file dưới đây chép nguyên từ acta-admin (nhánh `feat/gala`). Sửa ở admin thì chép lại sang đây.

- `components/sites/admin/gala-check-in/*`
- `hooks/queries/admin/gala-check-in/*`
- `types/admin/gala-check-in.type.ts`
- `app/api/admin/gala-event-api.ts`
- `app/api/APIRouters/admin-gala-event.router.ts`
- `components/ui/{dialog,alert-dialog,switch,button}.tsx`
- `hooks/use-mobile.ts`, `hooks/use-debounced-search.ts`

Có hai chỗ khác bản admin:

- `gala-check-in-queries.ts` lấy `useSession` từ `@/lib/session` thay cho `next-auth/react`.
- `components/gala/gala-check-in-page.tsx` dính thanh tab ở `top-0`, vì app không có thanh tiêu đề admin.

Phần riêng của app: `lib/session.tsx` (phiên từ token), `app/api/index.ts` (gọi API kèm `Bearer`), `components/gala/gala-token-gate.tsx` (ô dán token, thanh phiên, nút Xóa token) và `contexts/permission-context.tsx` (Super admin là `role === 'admin'`).
