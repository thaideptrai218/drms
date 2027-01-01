---
phase: 9
title: "Report and go-live"
status: pending
priority: P1
dependencies: [8]
---

# Phase 9: Report and go-live

<!-- Updated: Validation Session 1 -->

## Overview
Báo cáo đơn giản, lịch sử đơn và hướng dẫn để dùng hằng ngày.

## Requirements
- Functional: FR-036; phần lịch sử của FR-037.

## Architecture
- Báo cáo tính từ kết quả lần giao của từng tuyến, đếm theo **đơn**, không theo điểm. Đơn hẹn lại vẫn tính vào ngày của tuyến cũ.

## Related Code Files
- Create: `apps/api/src/routes/reports.ts`, `apps/api/src/reports/delivery-report.ts`, `apps/web/app/(app)/bao-cao/**`
- Create: `docs/{system-architecture.md,huong-dan-kho.md}`

## Implementation Steps
1. Báo cáo theo ngày, tuyến, tài xế; chi tiết chưa giao theo lý do, tờ để hôm khác tính riêng; số tờ cần đối chiếu.
2. Lịch sử từng đơn: lần giao, người, giờ máy và giờ server.
3. Chạy thử lại với các màn đổi lộ trình, rồi chuyển sang dùng chính thức.

## Success Criteria
- [ ] AC-13 đạt: 25 đơn, 20 đã giao, 5 chưa giao, có nhiều đơn cùng điểm và giao lại
- [ ] Một chuyến thật dùng "Tính lại từ đây" và "Để hôm khác", kết quả trong báo cáo đúng

## Risk Assessment
Số liệu lệch thường do đếm theo điểm thay vì theo đơn; test phải có điểm nhiều đơn.
