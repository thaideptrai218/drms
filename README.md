# DRMS

Web app giao hàng cho DNA Hoàng Nguyên: nhập hóa đơn KiotViet, tài xế tự tạo chuyến, xếp đường, giao hàng kể cả khi mất mạng.

## Chạy trên máy

Cần Node 24 và pnpm 10. Không cần Docker, không cần tài khoản dịch vụ nào.

```bash
pnpm install
pnpm dev
```

Web ở http://localhost:3000, API ở http://127.0.0.1:4000. Khi không có `DATABASE_URL`, API dùng database PGlite lưu trong `apps/api/.data`.

| Lệnh | Việc |
|---|---|
| `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` | Kiểm tra, giống CI |
| `pnpm --filter @drms/api db:generate` | Tạo migration sau khi sửa schema |
| `pnpm --filter @drms/api db:migrate` | Chạy migration lên `DATABASE_URL` |

## Cấu trúc

- `apps/web`: Next.js. Gọi API qua `/api/*` cùng tên miền (rewrite) để Safari giữ cookie đăng nhập.
- `apps/api`: Fastify, Drizzle, PostgreSQL.
- `packages/shared`: schema và quy tắc dùng chung cho web và API.
- `docs`: yêu cầu, thiết kế, wireframe. `plans`: kế hoạch từng bước.

Không đưa file Excel thật, key hay mật khẩu vào repo.
