---
phase: 1
title: "Foundation and deploy skeleton"
status: in-progress
priority: P1
dependencies: []
---

# Phase 1: Foundation and deploy skeleton

<!-- Updated: Validation Session 1 -->

## Overview
Khung dự án chạy được từ điện thoại qua web, API và database, trước khi viết nghiệp vụ.

## Requirements
- Functional: mở web thấy trang trạng thái; web gọi API qua cùng tên miền; API đọc được DB.
- Ngoại lệ: E1.
- Non-functional: TypeScript strict, không có key trong repo, chạy được trên máy không cần Docker.

## Architecture
```text
apps/web (Next.js, Vercel) --/api/* rewrite--> apps/api (Fastify, Render) --> Neon
packages/shared: zod schema, máy trạng thái, tọa độ, định dạng số
```
Test DB dùng PGlite chạy trong tiến trình. Migration bằng Drizzle, file SQL nằm trong repo.

## Related Code Files
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.gitignore`, `.env.example`, `README.md`
- Create: `apps/web/{next.config.ts,app/layout.tsx,app/globals.css,app/page.tsx}`, `apps/web/components/ui/*`
- Create: `apps/api/src/{server.ts,env.ts,db/client.ts,db/schema/index.ts,routes/health.ts}`, `apps/api/test/test-db.ts`
- Create: `packages/shared/src/index.ts`, `render.yaml`, `.github/workflows/ci.yml`

## Implementation Steps
1. Tạo workspace, khóa phiên bản. TypeScript ghim 6.0: typescript-eslint và eslint-config-next chỉ nhận dưới 6.1.
2. Fastify với zod, log có che thông tin nhạy cảm, mã lỗi chuẩn theo SRS mục 13, `/health` (không chạm DB) và `/health/db`.
3. Rewrite `/api/*`; web gọi `/health` ngay khi mở. Sau 3 giây chưa trả lời thì hiện "Đang khởi động máy chủ, khoảng 1 phút".
4. Chuyển màu, chữ, nút, cột mốc `.km`, icon từ `docs/wireframes/assets` thành component React. Font tự host.
5. CI: lint, typecheck, test, build.
6. Deploy Neon, Render, Vercel sau khi chủ dự án cho phép và có tài khoản. Chọn vùng Singapore cho cả ba nếu gói free có.

## Success Criteria
- [x] `pnpm test`, `pnpm build` đạt từ bản clone sạch
- [x] Trên máy: web gọi được API và DB qua `/api/*`; API tắt thì trang vẫn mở, có lời báo
- [ ] Sau deploy: mở trang trên điện thoại thật, thấy API và DB trả lời
- [ ] Sau deploy: cookie thử qua rewrite được Safari iPhone giữ lại
- [ ] Sau deploy: API ngủ rồi vẫn mở được app, không hiện lỗi

## Kết quả 02/01/2027
Xong phần chạy trên máy: 14 test, lint, kiểu, build đạt; đã thử bằng Chrome 360px lúc API tắt, lúc thức dậy, lúc hỏng hẳn. Database trên máy dùng PGlite. Không dùng Tailwind, CSS lấy thẳng từ wireframe. Còn lại: deploy và 3 mục "Sau deploy", chờ chủ dự án cho phép. Đã đạt từ bản clone sạch.

Cập nhật 01:56: chạy lại 14 test, lint, build đều đạt. Đã kết nối được Neon, Render, Vercel (Hobby). Neon có sẵn một project trống ở Singapore (`my-neon-project`, PostgreSQL 18, gói free). Chưa có repo GitHub, service Render hay project Vercel cho DRMS.

Cập nhật 02:10: đã deploy cả ba, xem [deployment.md](../../docs/deployment.md). Web, API và database trả lời qua địa chỉ chính thức. Repo đã public, `main` chỉ nhận pull request có CI đạt. Còn 3 mục "Sau deploy": mở trên điện thoại thật, cookie trên Safari (chưa có API nào đặt cookie nên thử cùng đăng nhập ở đầu phase 2), và mở app lúc API đang ngủ.

## Risk Assessment
Nếu Safari không giữ cookie qua rewrite thì dừng lại sửa ở đây, vì đăng nhập phụ thuộc vào nó.
