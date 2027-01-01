---
phase: 8
title: "Mid-trip route changes"
status: pending
priority: P1
dependencies: [7]
---

# Phase 8: Mid-trip route changes

<!-- Updated: Validation Session 1 -->

## Overview
Lộ trình thay đổi khi đang chạy: tính lại từ chỗ đang đứng, để điểm xa sang hôm khác, về trước một giờ. Làm sau khi đã chạy thử chuyến thật, để dùng được kinh nghiệm thật.

## Requirements
- Functional: FR-023 (từ vị trí GPS, dự phòng là điểm vừa giao).
- Ngoại lệ: F1 đến F6, F9 đến F22.

## Architecture
- `postponed` là người giao chủ động để lại, không tính là lần giao hỏng. Chuyến đích (nếu chọn) nằm trong sự kiện để ghi được khi mất mạng; server áp dụng, chuyến đích đã chạy hoặc đã hủy thì tờ về Chờ giao.
- `replan(from, remaining, via?, end)` dùng lại provider của phase 5: 1 lượt đo thứ tự hiện tại từ chỗ đang đứng, 1 lượt xếp lại. Trên 25 điểm còn lại thì chia đôi như phase 5.
- "Để hôm khác": 1 lượt cho tuyến đủ điểm, 1 lượt cho tuyến bỏ điểm. Chênh lệch phút, km lấy từ hai kết quả này, không đoán.
- "Về trước giờ": xếp hạng điểm theo đường chim bay để chọn ứng viên, rồi dùng 1 lượt Google kiểm tra; tối đa 3 vòng. Không kịp dù bỏ nhiều thì nói thẳng giờ về sớm nhất.
- Xếp tạm khi mất sóng chạy trên máy, dùng `stop-order.ts`, luôn có nhãn "tạm tính".
- Chuyển một tờ sang chuyến khác: gỡ khỏi chuyến đang chạy rồi mới thêm vào chuyến đích, trong cùng một transaction, vì một tờ chỉ được ở một chuyến.
- Trần lượt Google mỗi lần tính lại: 2 khi còn đến 25 điểm, 4 khi nhiều hơn. "Về trước giờ" có trần riêng 4 lượt; quá thì báo ước lượng, ghi "khoảng". Tất cả đi qua quota của phase 5.
- Chuyến luôn kết thúc ở kho.

## Related Code Files
- Create: `packages/shared/src/{return-time.ts,offline-order.ts}`
- Create: `apps/api/src/delivery/{replan-trip.ts,postpone-stops.ts}`, `apps/web/components/driver/replan/**`
- Modify: `packages/shared/src/{delivery-events.ts,apply-event.ts}` (thêm `postponed`)

## Implementation Steps
1. Vẽ wireframe các màn Tính lại từ đây, Để hôm khác, Về trước giờ; chủ dự án duyệt xong mới code.
2. "Tính lại từ đây": lấy GPS, gọi `replan`, màn so sánh hai đường trên bản đồ, Giữ nguyên hoặc Đổi, hoàn tác.
3. Nhắc tính lại một lần khi ghé khác thứ tự, thêm, bỏ điểm, hoặc đứng cách chặng dự kiến trên 5 km; chỉ nhắc lúc người dùng vừa bấm xong một việc.
4. "Để hôm khác": chọn một hoặc nhiều điểm, xem tiết kiệm, chọn chuyến đích, cảnh báo lệch khu vực.
5. Giờ về kho ước tính trên màn đang giao; "Về trước giờ"; "Ghé kho rồi đi tiếp"; "Ghé lại sau".

## Success Criteria
- [ ] Giao 10 điểm Tân Lạc rồi tính lại: điểm đầu là vị trí hiện tại, 10 điểm cũ giữ nguyên, kết thúc ở kho
- [ ] Để 2 điểm xa sang mai: thấy số phút và km bớt được, hai tờ nằm ở chuyến đích, không bị đếm là giao hỏng
- [ ] Làm lại hai bài trên khi mất mạng: có thứ tự tạm tính, sau đồng bộ không mất tờ nào
- [ ] Đi đúng thứ tự cả chuyến: không có lời nhắc nào
- [ ] Kết quả giao ở phase 6 vẫn đạt toàn bộ test cũ

## Risk Assessment
Ước lượng đường chim bay ở vùng núi lệch nhiều so với đường thật: luôn ghi "tạm tính", không dùng để tự quyết thay người lái.
