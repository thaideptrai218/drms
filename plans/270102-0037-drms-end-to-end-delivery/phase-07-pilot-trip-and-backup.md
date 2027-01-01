---
phase: 7
title: "Pilot trip and backup"
status: in-progress
priority: P1
dependencies: [6]
---

# Phase 7: Pilot trip and backup

<!-- Updated: Validation Session 1 -->

## Overview
Chuẩn bị tối thiểu để chạy thử một chuyến giao hàng thật, song song cách cũ.

## Requirements
- Non-functional: NFR-04, NFR-05, NFR-07, NFR-09.
- Ngoại lệ: D7, E6.

## Architecture
- Sao lưu bằng GitHub Actions, mã hóa trước khi lưu. GitHub Free có 500 MB, nên bản hằng ngày **bỏ dữ liệu ảnh**, giữ 30 ngày; ảnh sao lưu riêng mỗi tuần, giữ 2 bản. Quy trình báo lỗi khi tổng dung lượng vượt 400 MB.
- Khóa giải mã chủ dự án giữ ngoài GitHub.

## Related Code Files
- Create: `.github/workflows/backup.yml`, `scripts/restore-backup.sh`
- Create: `docs/{deployment-guide.md,runbook.md,huong-dan-tai-xe.md}`

## Implementation Steps
1. Sao lưu, rồi khôi phục cả dữ liệu lẫn ảnh vào một nhánh Neon trống và so số dòng từng bảng.
2. Rà soát bảo mật: CSP, giới hạn tần suất, quyền từng route, không có key trong gói web, log không có thông tin khách.
3. Đọc và ghi lại điều khoản Google về lưu thứ tự điểm; hỏi Google nếu văn bản không rõ. Bị cấm thì dừng, báo chủ dự án.
4. Bản in danh sách chuyến để dự phòng khi điện thoại hỏng; Admin ghi hộ kết quả, có đánh dấu và lý do (D7).
5. Chạy thử một chuyến thật; ghi lỗi vị trí, đường xe không vào được, lượt Google đã dùng, số phút dừng thực tế.

## Success Criteria
- [ ] AC-17: khôi phục thật thành công
- [ ] Một tuyến thật 20 đến 30 đơn chạy trọn, không mất kết quả nào
- [ ] Chủ dự án xác nhận tọa độ kho, xe, cách xử lý thông tin khách

## Kết quả (02/01/2027)

Đã có: sao lưu mã hóa và khôi phục (CI thử thật trên PostgreSQL 18 mỗi lần đổi code), CSP và các header bảo mật, bản in dự phòng, Admin ghi hộ (làm ở phase 6), `docs/runbook.md`, `docs/huong-dan-tai-xe.md`. Hướng dẫn triển khai dùng tiếp `docs/deployment.md`.

Rà soát bảo mật: mọi route khai báo quyền và có test; đăng nhập giới hạn số lần thử; log chỉ có method và đường dẫn, lỗi DB đã bỏ giá trị; key Google server không nằm trong web. CSP vẫn cho script nội tuyến, vì trang `/tai-xe` là file tĩnh mở từ máy nên không dùng được nonce. Chưa có giới hạn tần suất chung cho người đã đăng nhập, chỉ có ở đăng nhập và lượt Google.

Chờ chủ dự án:
- Repo đang **public**. Quy trình sao lưu từ chối chạy cho đến khi chủ dự án chọn (xem runbook).
- Tạo khóa, đặt secret, khôi phục thật vào Neon một lần (AC-17).
- Chuyến thử thật.

**Điều khoản Google** (Service Specific Terms, bản sửa 16/12/2026, mục 20; Terms of Service mục 3.2.3), đọc 02/01/2027, không phải ý kiến pháp lý:
- Mục 20.3 chỉ cho lưu lat, lng lấy từ Routes API, tối đa 30 ngày. Không có chữ nào về thứ tự ghé điểm. Không lưu km, thời gian, đường vẽ là đúng.
- App lưu thứ tự các điểm của chính mình, do người lái xem, sửa và bấm lưu. Văn bản không nói rõ thứ tự này có phải "Google Maps Content" không. **Cần hỏi Google.**
- Mục 20.2 cấm dùng nội dung Routes API cùng bản đồ không phải của Google. Sơ đồ tự vẽ của app (khi chưa có key web hoặc mất mạng) hiện số thứ tự nên có thể rơi vào đây. Có key web thì lúc có mạng app dùng bản đồ Google.

Chưa thấy điều khoản nào cấm thẳng việc lưu thứ tự nên không dừng, nhưng phải có câu trả lời của Google trước khi dùng chính thức.

## Risk Assessment
Dữ liệu khách thật nằm trên dịch vụ nước ngoài và tọa độ gửi cho Google: chủ dự án cần đồng ý trước bước chạy thử.
