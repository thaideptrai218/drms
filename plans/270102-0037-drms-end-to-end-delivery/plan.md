---
title: "DRMS: giao hàng từ kho đến tài xế"
description: "Nhập Excel KiotViet, tài xế tự tạo chuyến và quét hóa đơn, Google xếp đường, giao offline, báo cáo; sau đó là các mục MUST còn lại"
status: in-progress
priority: P1
branch: "main"
tags: []
blockedBy: []
blocks: []
created: "2027-01-01T17:39:18.148Z"
createdBy: "ck:plan"
source: skill
---

# DRMS: giao hàng từ kho đến tài xế

## Overview

> Viết lại 02/01/2027 theo luồng đã duyệt: hóa đơn vào bằng Excel KiotViet hoặc tạo tay; tài xế tự tạo chuyến, chọn hoặc quét hóa đơn vào chuyến, tự xếp đường.

Xây DRMS từ số 0 theo [SRS](../../docs/requirements/drms-mvp-requirements.md), [tech stack](../../docs/tech-stack.md), [design](../../docs/design-guidelines.md) và [wireframe](../../docs/wireframes/tai-xe.html) đã duyệt. Tình huống bất thường nằm ở [exception-handling.md](../../docs/exception-handling.md), mỗi phase ghi mã cần xử lý.

- **Đợt 1 (phase 1 đến 9):** nhập khách và hóa đơn, tạo chuyến, quét, xếp và sửa đường, giao hàng offline, chạy thử chuyến thật, đổi lộ trình giữa đường, báo cáo.
- **Đợt 2 (phase 10):** các mục MUST còn lại. Chưa xong phase 10 thì chưa được coi là nghiệm thu đủ MVP.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Foundation and deploy skeleton](./phase-01-foundation-and-deploy-skeleton.md) | Done (02/01/2027) |
| 2 | [Auth and master data](./phase-02-auth-and-master-data.md) | Done (02/01/2027) |
| 3 | [Customers and invoices](./phase-03-customers-and-invoices.md) | Done (02/01/2027) |
| 4 | [Trips and scanning](./phase-04-trips-and-scanning.md) | Done (02/01/2027), còn thử quét tờ giấy thật |
| 5 | [Google routing and route editor](./phase-05-google-routing-and-route-editor.md) | Code xong (02/01/2027). Chủ dự án chọn VIETMAP thay Google; đã gọi thật bằng dữ liệu bịa, chờ key trên Render và Vercel |
| 6 | [Driver offline delivery](./phase-06-driver-offline-delivery.md) | Code xong (02/01/2027), chờ thử trên iPhone và Android thật |
| 7 | [Pilot trip and backup](./phase-07-pilot-trip-and-backup.md) | Code xong (02/01/2027), chờ khóa sao lưu và chuyến thử thật |
| 8 | [Mid-trip route changes](./phase-08-mid-trip-route-changes.md) | Code xong (02/01/2027), chờ duyệt màn hình và chạy thử thật |
| 9 | [Report and go-live](./phase-09-report-and-go-live.md) | Code xong (02/01/2027), chờ chuyến thật |
| 10 | [Remaining MUST items](./phase-10-remaining-must-items.md) | Xong bước 1-3 (02/01/2027), bước 4-5 chờ chủ dự án |

## Dependencies

Không phụ thuộc plan khác. Các phase làm tuần tự. Phase 1 đến 4 không cần Google key, chỉ riêng ô bản đồ hiện khung trống.

Chủ dự án cần chuẩn bị:

| Cần | Trước phase | Nếu chưa có |
|---|---|---|
| Tài khoản GitHub, Vercel, Render, Neon (**đã có 02/01/2027**) | Bước deploy của phase 1 | Vẫn làm tiếp ở máy |
| File xuất KiotViet vài ngày, có tờ hủy và tờ bị sửa | Nghiệm thu phase 3 | File tự tạo theo đúng cột của file mẫu |
| Vài tờ hóa đơn giấy thật | Nghiệm thu phase 4 | File PDF mẫu đang có |
| Google Cloud đã bật billing, 2 key | Gọi thật ở phase 5 | Chạy bằng phản hồi mẫu trong test, không hiện như số thật |
| Tọa độ kho, danh sách xe, mức tiêu hao, giá nhiên liệu | Phase 7 | Dữ liệu mẫu ở môi trường dev |

## Quyết định thiết kế

| # | Quyết định | Lý do |
|---|---|---|
| 1 | Monorepo pnpm: `apps/web`, `apps/api`, `packages/shared` | Quy tắc trạng thái và kiểm tra dữ liệu dùng chung cho máy tài xế và server |
| 2 | Màn tài xế là **một** trang `/tai-xe`, đổi màn bên trong trang | Chuyển trang kiểu Next.js cần tải dữ liệu từ server nên hỏng khi mất mạng |
| 3 | Đăng nhập bằng tên đăng nhập và mật khẩu; Admin đặt lại mật khẩu | Không cần dịch vụ email. Khác NFR-04 (reset qua email) |
| 4 | Không lưu km, thời gian, đường vẽ của Google vào DB. Chỉ lưu thứ tự giao | Điều khoản Google chưa cho phép rõ. Mở lại tuyến cũ thì bấm "Tính lại" để xem km |
| 5 | Bản đồ tài xế chỉ có điểm đánh số và nét đứt minh họa | Hệ quả của số 4, và tài xế mở bản đồ không tốn lượt tính đường |
| 6 | Mọi truy vấn chạy qua `withActor(user, tx => ...)` | Thêm RLS ở phase 10 mà không phải sửa từng API |
| 7 | Chống trùng bằng ràng buộc trong DB, không chỉ kiểm tra trong code | Hai người bấm cùng lúc vẫn đúng (AC-15) |
| 8 | Kết quả giao là sự kiện chỉ thêm, không sửa. Trạng thái tính lại từ sự kiện | Gửi lại nhiều lần không nhân đôi, không mất lịch sử |
| 9 | Tài xế tự tạo chuyến và tự xếp đường. Kho, Admin sửa được mọi chuyến chưa đi; chuyến đang chạy chỉ người giữ sửa | Chủ dự án chốt: người quyết định là lái xe. Khác SRS mục 3.2 |
| 10 | Quét không tạo hóa đơn, chỉ đưa tờ đã có vào chuyến | Chủ dự án chốt |
| 11 | So nguyên link trong QR với link đã lưu của khách trước, tọa độ sau | Nhận ra khách không cần mạng, không nhầm khách sát nhau |
| 12 | Ảnh cửa hàng nén khoảng 80 KB, lưu trong Neon | Không thêm dịch vụ; 1.000 ảnh khoảng 80 MB trên 1 GB miễn phí của Neon |
| 13 | File Excel đọc trên máy, chỉ gửi cột cần dùng | File khách có CCCD, ngân hàng, công nợ |
| 14 | Đang đi thì tính lại từ vị trí hiện tại; app đề nghị, người lái quyết | Chủ dự án yêu cầu; tránh thứ tự nhảy liên tục |

## Yêu cầu nằm ở phase nào

| Phase | FR | AC |
|---|---|---|
| 2 | 001, 002 (API), 003, 004 (khu vực), 005 | 01 |
| 3 | 006, 007, 008, 009, 011, 012, 013 (XLSX), 014, 015 | 02, 04, 19 |
| 4 | 010, 016, 017, 025 | 03, 15 |
| 5 | 018, 019 (một mức), 020, 021, 022, 024, 039 (chặn cứng), 040 | 05, 06, 07 (kéo thả), 18 |
| 6 | 026 đến 035 | 08, 09, 10, 11, 12, 16 |
| 7 | (NFR) | 17 |
| 8 | 023 | 07 (tính lại) |
| 9 | 036, 037 (lịch sử) | 13 |
| 10 | 002 (RLS), 004 (lịch), 013 (CSV), 019 (ba mức), 035 (màn xung đột đầy đủ), 037 (CSV), 038, 039 (cảnh báo) | 14, 20 |

AC-05 và AC-18 viết cho ma trận và solver riêng. Vì dùng Google xếp tuyến, tiêu chí đổi thành: đủ điểm, đúng kho đầu cuối, không dài hơn thứ tự quét về thời gian, và báo lỗi khi có điểm không có đường tới.

## Tự phản biện

Chưa có người khác rà soát; đây là các lỗ hổng tự tìm và cách xử lý.

| Rủi ro | Xử lý |
|---|---|
| Google không cho lưu cả thứ tự điểm để dùng offline | Kiểm tra điều khoản trước go-live (phase 7). Tài xế luôn bấm xác nhận thứ tự trước khi đi. Nếu bị cấm: đổi adapter sang cách tính riêng |
| API Render ngủ đúng lúc tài xế mở app | Chuyến đang đi đọc từ máy trước, mạng sau. Màn khác hiện "Đang khởi động máy chủ" thay vì lỗi |
| iPhone tự xóa dữ liệu web lâu không mở | Hướng dẫn thêm vào màn hình chính, xin lưu bền, kiểm tra "sẵn sàng offline" trước khi rời kho, có bản in |
| Mỗi lượt Google trên 10 điểm có thể tính giá khác | Xem hóa đơn thật sau 5 lượt đầu ở phase 5, trước khi dùng hằng ngày |
| Chia 2 đoạn khi 26 đến 30 điểm làm tuyến kém hơn | Thử hai cách chia, so với thứ tự nhập, người dùng sửa được bằng tay |
| Mất dữ liệu trên gói free | Sao lưu mã hóa hằng ngày và thử khôi phục thật trước go-live |
| Ai cũng xem được sổ khách | Theo wireframe đã duyệt; khóa tài khoản có hiệu lực ngay, không có nút xuất sổ khách cho tài xế |
| Vercel Hobby là gói phi thương mại | Chủ dự án đã biết và chọn. Web không dùng tính năng riêng của Vercel để dễ chuyển |

## Tiêu chí xong đợt 1

- Nhập file KiotViet, tạo hai chuyến, quét 30 hóa đơn, xếp đường, sửa và giao hết trên điện thoại thật, trong đó có lúc tắt mạng và đóng mở lại app.
- Test tự động đạt, sao lưu đã khôi phục thử thành công, số lượt Google khớp với trang của Google.

## Còn cần xác nhận

Có mặc định nên không chặn việc code.

1. Mỗi điểm dừng trung bình bao nhiêu phút? Tạm lấy 7 phút, sửa được trong Cài đặt.
2. Sửa một hóa đơn trên KiotViet thì mã giữ nguyên hay thêm đuôi `.01`? App hỏi trước khi thay tờ cũ.
3. Mở lại chuyến cũ không thấy km cho tới khi bấm "Tính lại": chấp nhận được không?

## Validation Log

### Session 1, 02/01/2027
Hỏi 4 câu, chủ dự án trả lời:
1. Chuyến luôn kết thúc ở kho.
2. File KiotViet không lẫn hóa đơn mua tại quầy.
3. Chuyến đang chạy chỉ tài xế thêm đơn.
4. Chạy thử chuyến thật ngay sau giao offline, trước phần đổi lộ trình.

### Verification Results
- Tier: Full. Chưa có code nên chỉ kiểm được thư viện, đường dẫn, SRS và giới hạn dịch vụ.
- Sai đã sửa: lượt Google khi tính lại tự mâu thuẫn; sao lưu vượt 500 MB của GitHub Free; quét offline ngoài phạm vi service worker; sửa đường khi đang đi nằm ngoài `/tai-xe`; dung lượng Neon; TypeScript 7 chưa được bộ lint hỗ trợ.
- Chưa xác minh: Google có cho lưu thứ tự điểm không (phase 7); link rút gọn có ra tọa độ không (phase 3, bước 0).
