---
phase: 10
title: "Remaining MUST items"
status: pending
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

## Risk Assessment
FR-019 và FR-038 có thể không làm được với chi phí 0 đồng. Khi tới bước 4, chủ dự án chọn: trả phí, tự host, hoặc bỏ hai mục này.
