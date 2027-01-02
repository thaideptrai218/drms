---
phase: 5
title: "Google routing and route editor"
status: in-progress
priority: P1
dependencies: [4]
---

# Phase 5: Google routing and route editor

<!-- Updated: Validation Session 1 -->

## Overview
Google xếp thứ tự, tài xế sửa theo ý mình. Wireframe: `lo-trinh.html`.

## Requirements
- Functional: FR-018, FR-019 (một mức), FR-020 đến FR-022, FR-024, FR-039 (chặn cứng), FR-040.
- Ngoại lệ: C5 đến C9, E2, F7, F8, F10.
- Non-functional: dưới 30 giây; không gửi tên, số điện thoại, mã hóa đơn cho Google.

## Architecture
```ts
interface RoutingProvider {
  order(points: LatLng[], start: LatLng, end: LatLng): Promise<{ sequence: number[]; legs: Leg[] }>
  measure(pointsInOrder: LatLng[]): Promise<{ legs: Leg[] }>   // giữ nguyên thứ tự
}
```
- Đến 25 điểm: 1 lượt xếp. Từ 26 đến 30: xếp tạm theo đường thẳng, lấy điểm giữa M, gọi `kho -> M` và `M -> kho`.
- Điểm cuối luôn là kho. Điểm đầu là tham số, để phase 8 tính lại từ chỗ đang đứng.
- "Đi hết từng khu" dùng chung cách nối hai đoạn của trường hợp 26 đến 30 điểm: mỗi khu 1 lượt, điểm nối là điểm của khu sau gần khu trước nhất.
- So với thứ tự quét: 1 lượt (đến 25 điểm) hoặc 2 lượt. Thứ tự quét nhanh hơn thì giữ thứ tự quét.
- Quota: trong một transaction, khóa dòng của tháng, cộng trước số lượt rồi mới gọi. Hết trần 4.500 thì từ chối. Không hoàn lượt khi timeout. Tháng tính theo giờ Pacific như Google.
- Km, thời gian, đường vẽ chỉ trả về màn hình; DB lưu thứ tự, số lượt, mã lỗi.
- `trip_versions` không sửa sau khi tạo; lưu thay đổi gửi kèm `expectedVersion`, lệch thì 409. Thêm bớt hóa đơn làm đường đi thành "đã cũ".
- Thuật toán kéo của `assets/route-editor.js` chuyển thành hook `use-route-editor.ts`.

## Related Code Files
- Create: `apps/api/src/routing/{routing-provider.ts,google-routes-provider.ts,split-stops.ts,routing-quota.ts,plan-trip.ts}`, `apps/api/src/trips/save-version.ts`
- Create: `apps/api/src/db/schema/{trip-versions,routing-usage}.ts`, `apps/api/test/fixtures/google-routes/*.json`
- Create: `packages/shared/src/stop-order.ts`, `apps/web/components/map/{route-map.tsx,km-marker.ts}`
- Create: `apps/web/components/route-editor/{use-route-editor.ts,route-editor.tsx,tap-order-map.tsx,route-suggestions.tsx}`

## Implementation Steps
1. Đọc lại tài liệu Compute Routes; adapter với field mask tối thiểu, `TRAFFIC_UNAWARE`, `optimizeWaypointOrder`. Kiểm tra đủ và không trùng điểm.
2. Lỗi: 429 và 5xx thử lại tối đa 1 lần có tính quota; 400 và 403 không thử lại; không có đường thì nêu đúng điểm.
3. Bản đồ Google: tạo một lần mỗi trang, cột mốc đánh số, nét liền là đường thật. Dùng lại bản đồ này để chọn tọa độ bằng tay cho kho và khách: kéo bản đồ dưới ghim đứng giữa màn hình, bấm "Lấy điểm này".
4. Kết quả: km, thời gian chạy, giờ về kho gồm phút dừng, tiền nhiên liệu nếu xe đủ số liệu, chênh lệch, nhãn "ước tính".
5. Kéo bằng tay cầm, tự cuộn, hủy khi gián đoạn; nút Đầu tiên, Sớm hơn, Muộn hơn, Cuối cùng; hoàn tác; chạm trên bản đồ.
6. Gợi ý: bản của bạn, Google, đi ngược chiều, đi hết từng khu, giữ khách đầu và cuối. Chỉ gọi khi bấm chọn. Đánh dấu "điểm xa" bằng ước lượng đường chim bay, ghi "khoảng".
7. "Đi theo đường này": kiểm tra đủ điều kiện, lưu version và bản chụp tên, điện thoại, vị trí, mã, ảnh.
8. Hết lượt hoặc Google lỗi: vẫn xếp tay và đi được, nhãn "chưa tính đường".
9. Key server giới hạn đúng Routes API; key web giới hạn tên miền. Đặt thêm quota ở Google Cloud.
10. Gọi thật 5 lượt với điểm không phải khách thật, rồi đối chiếu trang billing.

## Success Criteria
- [ ] AC-05, AC-06, AC-18 theo tiêu chí đã đổi trong `plan.md`; AC-07 phần kéo thả
- [ ] Test 1, 25, 26, 30 điểm: đủ điểm, đúng kho đầu cuối; 31 điểm bị từ chối kèm gợi ý tách
- [ ] Kéo 20 lần không phát sinh lượt Google nào
- [ ] 20 yêu cầu cùng lúc khi còn 2 lượt chỉ cho đúng 2 lượt đi
- [ ] Hóa đơn 5 lượt thử là 0 đồng, đúng loại phí dự kiến

## Kết quả (02/01/2027)

Code xong, test tự động đạt với phản hồi mẫu. Chưa xong phần cần Google thật:
- Key server trên máy bị Google trả 403 `Permission denied on the service` (1 lượt thử). Cần kiểm tra trong Google Cloud: bật Routes API, bật billing, key không bị giới hạn sai API.
- Chưa có key web (`NEXT_PUBLIC_GOOGLE_MAPS_KEY`), nên bản đồ Google và "Chọn trên bản đồ" chưa được xem với bản đồ thật. Thiếu key thì app vẽ sơ đồ.
- Chưa đối chiếu billing (bước 10).

## Risk Assessment
Nếu lượt tối ưu trên 10 điểm bị tính khác mức đã đọc, dừng lại báo chủ dự án.
