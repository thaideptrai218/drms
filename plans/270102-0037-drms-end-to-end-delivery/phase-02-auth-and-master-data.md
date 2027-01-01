---
phase: 2
title: "Auth and master data"
status: in-progress
priority: P1
dependencies: [1]
---

# Phase 2: Auth and master data

<!-- Updated: Validation Session 1 -->

## Overview
Tài khoản ba vai trò, kho, xe, khu vực. Khách hàng chuyển sang phase 3 vì đi cùng phần nhập Excel.

## Requirements
- Functional: FR-001, FR-002 (API), FR-003, FR-004 (khu vực), FR-005.
- Ngoại lệ: E4 (phần khóa tài khoản).

## Quyền

| Việc | Admin | Kho | Tài xế |
|---|---|---|---|
| Nhập hóa đơn, tạo tay, sửa khách, thêm ảnh và tọa độ | Có | Có | Có |
| Tạo chuyến, chọn hóa đơn, xếp đường | Mọi chuyến chưa đi | Mọi chuyến chưa đi | Chuyến của mình, kể cả đang đi |
| Xem chuyến người khác | Có | Có | Chỉ tên, người giữ |
| Ghi kết quả giao | Sửa ngoại lệ, có lý do | Chỉ xem | Chuyến của mình |
| Tài khoản, kho, xe, trần Google | Có | Chỉ xem | Không |

Khác SRS mục 3: tài xế xem được sổ khách và tự tạo chuyến, theo wireframe đã duyệt.

## Architecture
- Better Auth, plugin username và admin, adapter Drizzle. Đọc tài liệu chính thức trước khi viết: tắt đăng ký, `trustedOrigins` sau proxy, gắn vào Fastify.
- Phiên 14 ngày, cookie httpOnly, Secure, SameSite=Lax; kiểm tra Origin với mọi lệnh ghi.
- Bảng: `users`, `user_roles`, `warehouses`, `regions`, `vehicles`, `audit_logs`, đều có `org_id`.
- `requireRole(...)` bắt buộc trên từng route; test quét toàn bộ route và báo lỗi nếu thiếu.
- `regions` có bảng tên thay thế để ghép cột "Khu vực" của KiotViet với tên ngắn như "Tân Lạc", "Trong TP".

## Related Code Files
- Create: `apps/api/src/auth/{auth.ts,require-role.ts,with-actor.ts}`, `apps/api/src/db/schema/{identity,resources,audit}.ts`
- Create: `apps/api/src/routes/{users,warehouses,vehicles,regions}.ts`, `packages/shared/src/{roles.ts,phone.ts,coordinates.ts}`
- Create: `apps/web/app/dang-nhap/page.tsx`, `apps/web/app/(app)/{layout.tsx,cai-dat/**}`

## Implementation Steps
1. Schema, migration, lệnh tạo Admin đầu tiên (mật khẩu nhập lúc chạy, không ghi vào file).
2. Đăng nhập, đăng xuất, đổi mật khẩu; Admin tạo, khóa, đặt lại mật khẩu, phân vai. Khóa thì hủy phiên ngay.
3. Khung 3 tab Chuyến, Hóa đơn, Khách; nút Cài đặt ở góc màn Chuyến.
4. Kho, xe, khu vực. Mức tiêu hao và giá nhiên liệu để trống được, khi trống thì không hiện tiền.
5. Audit khi tạo, sửa, khóa, đổi vai; không ghi số điện thoại hay địa chỉ vào audit.

## Success Criteria
- [x] AC-01, phần API của Admin: tài xế bị 403 trên mọi route (phần chuyến người khác nghiệm thu ở phase 4)
- [x] Khóa tài khoản có hiệu lực ngay
- [x] Ảnh chụp các màn 360px không tràn ngang

## Kết quả 02/01/2027
Code xong trên máy, nhánh `feat/auth-and-master-data`. Đã thử cả luồng bằng Chrome 360px. Chưa deploy, chưa thử Safari.

Khác thiết kế ban đầu:
- Không dùng plugin admin và không mở cổng HTTP của Better Auth: API của mình tạo, khóa, đặt lại mật khẩu để audit nằm chung transaction.
- Mỗi người một vai trò, cột `role` trong `users`, không có bảng `user_roles`. Admin làm được mọi việc của Kho.
- Giới hạn đăng nhập: sai 10 lần trong 5 phút thì tài khoản đó phải chờ. Đếm trong bộ nhớ, server khởi động lại thì đếm lại.
- Mọi form sửa gửi kèm `version`; form cũ bị từ chối (E3).
- Luôn có đúng một kho đang dùng, trừ lúc chưa tạo kho nào.
- `phone.ts` chuyển sang phase 3, nơi dùng lần đầu. Chưa có profile routing cho xe vì Google Routes chỉ có chế độ ô tô.

Tọa độ kho: dán từ Google Maps hoặc bấm "Lấy chỗ đang đứng". Chọn trên bản đồ làm ở phase 5.

Chưa kiểm được: tranh chấp khóa giữa nhiều kết nối (PGlite chỉ có một kết nối), thử cùng AC-15 ở phase 4. Đăng nhập đang chạy đúng lúc bị đặt lại mật khẩu có thể giữ được phiên cũ; rất hiếm, khóa tài khoản thì vẫn chặn được.

- [ ] Sau deploy: tạo quản trị đầu tiên, đăng nhập trên Safari iPhone, đóng mở lại vẫn còn đăng nhập

## Risk Assessment
Màn đăng nhập và cài đặt chưa có wireframe: dựng theo design guidelines, gửi ảnh cho chủ dự án xem.
