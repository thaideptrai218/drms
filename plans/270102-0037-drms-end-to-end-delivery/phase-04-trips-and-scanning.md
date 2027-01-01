---
phase: 4
title: "Trips and scanning"
status: done
priority: P1
dependencies: [3]
---

# Phase 4: Trips and scanning

<!-- Updated: Validation Session 1 -->

## Overview
Tạo nhiều chuyến, chọn hoặc quét hóa đơn vào chuyến. Wireframe: `tai-xe.html`.

## Requirements
- Functional: FR-010, FR-016, FR-017, FR-025.
- Ngoại lệ: B1 đến B8, C1 đến C5, C11, A3 (phần trong chuyến), E3.

## Architecture
```text
QR -> chuẩn hóa link -> so với maps_link trên máy -> thấy khách
                     -> không thấy, có mạng -> API mở link -> tọa độ -> khách trong 50 m
                     -> không có khách -> "Vị trí này của khách nào?" -> lưu vào sổ
khách -> hóa đơn chờ giao -> thêm vào chuyến
```
- `trips`: tên, ngày, khu vực, người giao, xe, trạng thái `draft | ready | running | done | cancelled`, `version`.
- `trip_invoices`: partial unique index trên `invoice_id` khi đang hoạt động. Đây là chốt chặn C1, không dựa vào kiểm tra trong code.
- Chuyển chuyến là một transaction: khóa hai chuyến theo thứ tự id, gỡ, thêm, tăng version cả hai.
- Mở màn quét thì tải sẵn danh mục gọn (khách, link, hóa đơn chờ) vào IndexedDB. Quét khi mất mạng vẫn nhận ra khách **nếu màn quét đã mở sẵn** (service worker chỉ giữ `/tai-xe`), nhưng **thêm vào chuyến cần có mạng**: tờ quét được xếp hàng, có mạng thì gửi và báo tờ nào đã bị người khác lấy.
- Một điểm giao = các hóa đơn cùng `customer_location`. Hai khách khác nhau không tự gộp dù cùng tọa độ.

## Related Code Files
- Create: `packages/shared/src/{normalize-maps-link.ts,trip-status.ts,trip-name.ts}`
- Create: `apps/api/src/trips/{trips-service.ts,add-invoices.ts,move-invoices.ts}`, `apps/api/src/scan/identify-location.ts`, `apps/api/src/db/schema/trips.ts`
- Create: `apps/web/app/(app)/chuyen/**`, `apps/web/components/scan/**`, `apps/web/lib/{qr-scanner.ts,scan-catalog.ts}`

## Implementation Steps
1. Chuyến: tạo, đổi tên và ngày, hủy, danh sách. Tên tự đặt theo ngày và khu vực.
2. Chọn hóa đơn theo khu vực, chọn cả nhóm, chuyển từ chuyến khác.
3. Quét liên tục bằng `zxing-wasm`, đọc mọi mã trong khung, bỏ mã VietQR, bỏ qua mã vừa quét trong 3 giây; đèn flash, chọn ảnh, dán link.
4. Các kết quả quét: một tờ, nhiều tờ, ở chuyến khác, không có tờ nào, khách gần nhau, tọa độ lạ, đã giao.
5. Lưu tọa độ mới cho khách kèm link, để lần sau khớp ngay.
6. Nhắc chuyến quá ngày; Kho và Admin hủy được.

## Success Criteria
- [x] AC-03 với mã QR tạo để thử, camera giả lập
- [ ] Quét được tờ thật trên một iPhone và một Android (chủ dự án)
- [x] Màn quét đang mở, tắt mạng, quét tờ của khách đã có link: ra đúng khách
- [x] AC-15: hai yêu cầu cùng lúc trên Postgres thật, chỉ một thành công, người kia thấy tên người giữ
- [x] AC-01, phần chuyến: tài xế sửa chuyến người khác bị 403
- [x] E4: khóa tài khoản còn chuyến đang mở thì liệt kê các chuyến đó
- [x] Hủy chuyến nháp thì mọi hóa đơn về Chờ giao

## Risk Assessment
PGlite chỉ có một kết nối nên không chứng minh được tranh chấp; phép thử AC-15 chạy trên Postgres thật trong CI.
Khớp link chỉ nhanh nếu chuỗi trong QR giống cột Ghi chú. Mẫu hiện có cho thấy giống; khi lệch thì vẫn còn đường tọa độ.
