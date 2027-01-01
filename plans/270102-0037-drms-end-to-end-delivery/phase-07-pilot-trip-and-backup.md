---
phase: 7
title: "Pilot trip and backup"
status: pending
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

## Risk Assessment
Dữ liệu khách thật nằm trên dịch vụ nước ngoài và tọa độ gửi cho Google: chủ dự án cần đồng ý trước bước chạy thử.
