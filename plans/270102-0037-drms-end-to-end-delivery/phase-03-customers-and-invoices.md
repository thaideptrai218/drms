---
phase: 3
title: "Customers and invoices"
status: in-progress
priority: P1
dependencies: [2]
---

# Phase 3: Customers and invoices

<!-- Updated: Validation Session 1 -->

## Overview
Đưa khách và hóa đơn vào hệ thống từ hai file KiotViet, hoặc tạo tay. Wireframe: `kho.html`.

## Requirements
- Functional: FR-006 đến FR-009, FR-011, FR-012, FR-013 (XLSX), FR-014, FR-015.
- Ngoại lệ: A1 đến A14, C6, E3, E5, E7.

## Architecture
```text
File khách   -> đọc trên máy, chỉ lấy cột cần -> API: xem trước -> lưu khách -> mở link từng nhóm 10 -> tọa độ
File hóa đơn -> gộp dòng theo Mã hóa đơn       -> API: xem trước -> lưu hóa đơn, nối qua Mã khách hàng
```
| Trường | File hóa đơn | File khách |
|---|---|---|
| Khóa | `Mã hóa đơn` | `Mã khách hàng` |
| Nối | `Mã khách hàng` | |
| Dùng | `Thời gian`, `Trạng thái`, `Ghi chú giao hàng`, tên, điện thoại, địa chỉ, khu vực, phường; cụm `(Người nhận)` | tên, `Điện thoại`, `Địa chỉ`, `Khu vực giao hàng`, `Phường/Xã`, `Ghi chú` (link) |
| Bỏ, không gửi lên | tiền, mặt hàng | giới tính, ngày sinh, CCCD, ngân hàng, thuế, công nợ |

- `customers` unique `(org_id, code)`; `customer_locations` có `lat, lng, source, maps_link, verified_at`, không ghi đè mà thêm bản mới. `customer_photos` lưu JPEG khoảng 80 KB (Safari không ghi được WebP) dạng bytea trong Neon, tách bảng để danh sách không kéo theo ảnh.
- `invoices` unique `(org_id, code)`; trạng thái `waiting | in_trip | delivered | cancelled | not_needed`, kèm `due_date`, `import_id`. Không có cột tiền.
- `imports` lưu kết quả từng dòng để hoàn tác và xem lại.
- Nhận cột theo **tên**, không theo vị trí, vì KiotViet cho đổi cột khi xuất.

## Related Code Files
- `packages/shared/src/{phone,maps-url,vietnam-time,kiotviet,customers,invoices,imports}.ts`
- `apps/api/src/{customers,invoices,imports,links}/**`, `apps/api/src/routes/{customers,invoices,imports}.ts`, `apps/api/src/db/schema/{customers,invoices,imports}.ts`
- `apps/web/app/(app)/{khach,hoa-don}/**`, `apps/web/components/{customers,invoices,imports}/**`, `apps/web/lib/{excel-reader,compress-photo,import-groups}.ts`

## Implementation Steps
0. Thử trước: mở một link rút gọn thật trên máy, xác nhận lấy được tọa độ mà không đọc nội dung trang. Không được thì dừng, tìm cách khác, vì cả luồng dựa vào nó.
1. Parser link Google Maps và test cho mọi dạng trong SRS mục 10.1. `/@lat,lng` và place ID không được coi là điểm giao.
2. Mở link rút gọn: chỉ HTTPS, chỉ tên miền Google cho phép, tối đa 5 lần chuyển, kiểm tra IP mỗi lần, hết giờ sau 5 giây, không đọc nội dung trang.
3. Đọc file trên máy: tối đa 5 MB, 5.000 dòng; lấy giá trị dạng chữ, giữ số 0 đầu.
4. Xem trước là tính toán của server và không ghi gì; khi lưu thì kiểm tra lại trong một transaction.
5. Nhập hóa đơn có khách chưa có trong sổ thì tạo luôn khách, đánh dấu chưa có tọa độ.
6. Tạo hóa đơn tay; tab Hóa đơn với lọc, tìm không dấu, "Không cần giao" nhiều tờ. File chỉ gồm hóa đơn cần giao nên không có bước lọc.
7. Sổ khách: danh sách, chi tiết, thêm, sửa, ảnh, lấy chỗ đang đứng (dùng lại `CoordinatesField` của phase 2). Chọn điểm trên bản đồ cần key Google nên làm ở phase 5.
8. Viết bộ file thử tự tạo cho từng ngoại lệ A1 đến A14. File thật của chủ dự án chỉ chạy trên máy, không đưa vào repo.

## Success Criteria
- [x] Hai file mẫu nhập đúng: 2 dòng hàng thành 1 hóa đơn, nối đúng khách, có tọa độ từ cột Ghi chú
- [x] Nhập lại cùng file: 0 hóa đơn mới
- [x] AC-02, AC-04, AC-19 đạt
- [x] Yêu cầu gửi lên server không chứa cột tiền, CCCD, ngân hàng
- [x] 150 link mở hết kể cả khi ngắt mạng giữa chừng rồi chạy tiếp

## Đã chốt khi làm
- Bước 0 đạt: link rút gọn thật trả tọa độ ngay ở lần chuyển đầu, không đọc nội dung trang.
- Link nằm ở `delivery_points` (điểm giao), vì một khách có thể có nhiều địa chỉ (A6). Ô trống trong file không xóa dữ liệu đang có.
- Theo bảng quyền phase 2, tài xế được nhập Excel, nhưng chỉ hoàn tác lần nhập của mình. Hủy, "Không cần giao" và ẩn khách: chỉ Kho, Admin.
- Hoàn tác chỉ xóa bản ghi do lần nhập tạo ra, chưa ai dùng hay sửa. Phần cập nhật và hủy trên bản ghi cũ giữ nguyên, màn hình có báo.
- Mỗi khách, hóa đơn nhớ KiotViet nói gì lần trước (`seen`). Nhập lại file cũ không ghi đè chỗ đã sửa trong DRMS; chỉ khi KiotViet đổi thật thì mới cập nhật.
- Hóa đơn sửa nhiều lần (`.01`, `.02`): hỏi thay bản mới nhất còn hiệu lực. File bỏ trống người nhận thì giữ địa chỉ giao đang có.
- Google không trả lời thì link vẫn chờ, không bị coi là hỏng.
- File do tài xế nhập có tờ đã hủy trên KiotViet thì vẫn hủy ở đây, vì đó là quyết định trên KiotViet.
- `due_date` và phần "Cho vào chuyến" làm ở phase 4. A3, tờ trong chuyến chưa đi: hiện mới cảnh báo; gỡ khỏi chuyến làm ở phase 4.

## Risk Assessment
File mẫu chỉ có 1 hóa đơn, 1 khách. Cần file xuất nhiều ngày, có tờ hủy, tờ bị sửa, khách lẻ để chốt A1, A4, A5.
