# DRMS

Web app giao hàng cho DNA Hoàng Nguyên: nhập hóa đơn KiotViet, tài xế tự tạo chuyến, xếp đường, giao hàng kể cả khi mất mạng.

## Chạy trên máy

Cần Node 24 và pnpm 10. Không cần Docker, không cần tài khoản dịch vụ nào.

```bash
pnpm install
pnpm dev
```

Tạo tài khoản quản trị đầu tiên (tắt `pnpm dev` trước, vì database trên máy chỉ cho một chương trình mở):

```bash
pnpm --filter @drms/api admin:create
```

Web ở http://localhost:3000, API ở http://127.0.0.1:4000. Khi không có `DATABASE_URL`, API dùng database PGlite lưu trong `apps/api/.data`.

| Lệnh | Việc |
|---|---|
| `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` | Kiểm tra, giống CI |
| `pnpm --filter @drms/web test:browser` | Đi một chuyến mất mạng trong Chrome thật, trên bản production và database trống trong bộ nhớ |
| `pnpm --filter @drms/api db:generate` | Tạo migration sau khi sửa schema |
| `pnpm --filter @drms/api db:migrate` | Chạy migration lên `DATABASE_URL` |
| `pnpm --filter @drms/api admin:create` | Tạo quản trị đầu tiên, hỏi mật khẩu khi chạy |

## Cấu trúc

- `apps/web`: Next.js. Gọi API qua `/api/*` cùng tên miền (rewrite) để Safari giữ cookie đăng nhập.
- `apps/api`: Fastify, Drizzle, PostgreSQL.
- Mỗi route API phải khai báo `config.access` (ai được gọi); thiếu thì server không khởi động.
- `/tai-xe` là một trang riêng, chạy được khi mất mạng: `apps/web/lib/offline` lưu trên máy, `apps/web/public/sw.js` mở trang. Đổi cấu trúc IndexedDB thì phải giữ kết quả chưa gửi.
- `packages/shared`: schema và quy tắc dùng chung cho web và API.
- `docs`: yêu cầu, thiết kế, wireframe. `plans`: kế hoạch từng bước.

Không đưa file Excel thật, key hay mật khẩu vào repo.
