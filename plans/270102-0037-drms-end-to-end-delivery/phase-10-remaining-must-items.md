---
phase: 10
title: "Remaining MUST items"
status: in-progress
priority: P2
dependencies: [9]
---

# Phase 10: Remaining MUST items

<!-- Updated: Validation Session 1 -->

## Overview
Hoàn tất các mục MUST đã hẹn đợt 2, ưu tiên theo những gì chạy thử cho thấy.

## Requirements
- FR-002: RLS làm lớp chặn thứ hai.
- FR-004: lịch giao lặp theo thứ, ngày riêng, ngày nghỉ.
- FR-013: nhập CSV và tự ghép cột.
- FR-019: ba mức Nhanh, Cân bằng, Tiết kiệm.
- FR-035, BR-07: màn xử lý xung đột đầy đủ (lọc, lịch sử), Admin sửa kết quả chuyến đã đóng.
- FR-037: xuất CSV (SHOULD).
- FR-038: provider thứ hai. FR-039: cảnh báo 50, 80, 95% và màn chỉnh trần.

## Architecture
- RLS: API dùng role không sở hữu bảng; `withActor` đặt `app.user_id` và `app.role` trong transaction. Mặc định từ chối.
- Ba mức ưu tiên cần ma trận và bộ xếp riêng, vì Google chỉ tối ưu theo cách của Google. Ma trận 31 điểm tốn 961 phần tử mỗi lần, trong khi mức miễn phí là 10.000 mỗi tháng, tức khoảng 10 lần. Cần provider khác hoặc trả phí.
- Provider thứ hai phải đi kèm bản đồ hợp lệ với dữ liệu của nó; không vẽ dữ liệu Google lên bản đồ khác. Không tự chuyển provider khi hết lượt.

## Related Code Files
- Create: `apps/api/src/routing/<provider-thu-hai>-provider.ts`, `apps/api/src/routing/matrix-solver.ts`
- Create: migration RLS, `apps/web/app/(app)/cai-dat/{xung-dot,lich-giao,nha-cung-cap}/**`
- Modify: `apps/api/src/auth/with-actor.ts`, `apps/web/lib/excel-reader.ts`, `apps/api/src/delivery/resolve-conflict.ts`, `packages/shared/src/kiotviet-columns.ts`

## Implementation Steps
1. Màn xung đột và sửa kết quả có audit.
2. RLS, chạy lại toàn bộ test quyền với role mới.
3. Lịch giao, CSV, cảnh báo quota, xuất CSV (chặn công thức nguy hiểm).
4. So sánh provider bằng giá và điều khoản hiện hành, trình chủ dự án chọn, rồi mới viết adapter và bộ xếp.
5. So sánh với tuyến đi thật (AC-20), chủ dự án duyệt.

## Success Criteria
- [ ] AC-14, AC-20 đạt; chạy lại toàn bộ AC-01 đến AC-20
- [ ] Mọi FR MUST có ít nhất một test, hoặc có ghi nhận chủ dự án đồng ý lùi

## Kết quả (02/01/2027)

Bước 1 đến 3 đã code và có test:
- Đối chiếu: lọc theo đã xử lý hay chưa, trái nhau hay gửi muộn. Giữ ở `/doi-chieu`, không tạo thêm `cai-dat/xung-dot`.
- RLS trên mọi bảng, mặc định từ chối. API đổi sang vai `drms_app` trong từng giao dịch, nên không cần chuỗi kết nối mới. Database tự chặn: đọc dữ liệu tổ chức khác, tài xế sửa chuyến người khác, ghi kết quả thay người khác, sửa hoặc xóa lịch sử. **Không** chặn tài xế đọc tên chuyến của người khác, vì app cần hiện "tờ này đang ở chuyến của ai"; phần đó vẫn do API lo. Đăng nhập và đếm lượt Google chạy bằng quyền chủ database.
- Lịch giao: thứ trong tuần theo khu vực, ngày nghỉ, ngày giao thêm. Chỉ gợi ý, không chặn.
- Nhập CSV, ghép cột và nhớ cách ghép trên máy đó.
- Cảnh báo 50, 80, 95% và trần lượt Google. Không đặt được quá 5.000 là mức miễn phí, nên chưa có đường nào phát sinh tiền. Màn ở `cai-dat/luot-google`.
- Xuất CSV báo cáo, chặn công thức, không có số điện thoại và địa chỉ.

Bước 4: có [bảng so sánh](./reports/routing-provider-comparison.md), **chờ chủ dự án chọn**. Chưa viết adapter thứ hai và bộ xếp ba mức.

Chưa làm: đếm số lượt mở bản đồ (FR-039); AC-14 phần nhà cung cấp B; AC-20 và lượt chạy lại toàn bộ AC cần chuyến thật.

## Risk Assessment
FR-019 và FR-038 có thể không làm được với chi phí 0 đồng. Khi tới bước 4, chủ dự án chọn: trả phí, tự host, hoặc bỏ hai mục này.
