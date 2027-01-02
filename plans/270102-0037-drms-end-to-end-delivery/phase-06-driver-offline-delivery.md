---
phase: 6
title: "Driver offline delivery"
status: in-progress
priority: P1
dependencies: [5]
---

# Phase 6: Driver offline delivery

<!-- Updated: Validation Session 1 -->

## Overview
Bắt đầu chuyến, dẫn đường từng điểm, ghi kết quả kể cả khi mất mạng, về kho. Wireframe: `giao-hang.html`.

## Requirements
- Functional: FR-026 đến FR-035. FR-023 nằm ở phase 8.
- Ngoại lệ: F9 (ghi kết quả ở bất kỳ điểm nào), C10, C11, D3, D4, D6 đến D12, D14 đến D18, E1.
- Non-functional: tắt mạng, đóng app, mở lại vẫn đủ tuyến và hàng đợi; xác nhận giao dưới 3 bước.

## Architecture
```text
Chạm "Đã giao" -> một transaction IndexedDB: thêm sự kiện + cập nhật màn hình -> "Đã lưu trên máy"
Có mạng / mở lại app / bấm tay -> gửi tuần tự -> server trả từng sự kiện: ack | duplicate | conflict | retry
ack, duplicate -> xóa khỏi hàng đợi;  conflict -> giữ, báo kho;  401 -> giữ, yêu cầu đăng nhập lại
```
- `applyEvent(state, event)` nằm trong `packages/shared`, máy và server dùng chung. "Giao cuối tuyến" là kết quả của hàm này nên chạy được offline.
- Server: `event_id` unique, người thực hiện lấy từ phiên, khóa dòng đơn rồi mới áp dụng. Sự kiện của version cũ vẫn nhận nếu hóa đơn còn thuộc chuyến và chưa có kết quả cuối.
- Loại sự kiện: `delivered`, `failed`, `retry_end`, `rescheduled`, `corrected`. Sửa kết quả là thêm sự kiện mới trỏ tới sự kiện cũ.
- Kết quả gửi muộn, khi chuyến đã đóng hoặc tờ đã sang chuyến khác: lưu sự kiện, tờ vào "Cần đối chiếu", không tự ghi đè.
- Chuyến đang chạy chỉ người giữ chuyến sửa được; Kho và Admin chỉ xem. Hai máy của cùng một người lệch version thì 409, giữ thứ tự trên máy và hỏi.
- Sửa thứ tự và thêm đơn khi đang đi nằm **trong** `/tai-xe`, dùng lại component của phase 5, không chuyển sang trang khác.
- Mất mạng không có nền bản đồ Google: hiện danh sách điểm, không để ô trống.
- "Giao lại" đưa điểm xuống cuối như wireframe. Phase 8 mới xếp chung vào đường về.
- Kết quả trái nhau: giữ cả hai, tờ vào "Cần đối chiếu", Admin chọn ở một màn tối giản.
- Dữ liệu trên máy tách theo người dùng, gồm cả ảnh cửa hàng của chuyến. Service worker chỉ lưu vỏ app và `/tai-xe`, **không** lưu phản hồi API.

## Related Code Files
- Create: `packages/shared/src/{delivery-events.ts,apply-event.ts,google-maps-navigation-url.ts}`
- Create: `apps/web/app/tai-xe/page.tsx`, `apps/web/components/driver/**`, `apps/web/lib/offline/{db.ts,outbox.ts,sync.ts,readiness.ts}`
- Create: `apps/web/app/sw.ts`, `apps/web/app/manifest.ts`, route handler của Serwist
- Create: `apps/api/src/delivery/{sync-events.ts,start-trip.ts,complete-trip.ts,resolve-conflict.ts}`, `apps/api/src/db/schema/delivery.ts`

## Implementation Steps
1. Làm phần khó trước: service worker với `@serwist/turbopack` theo tài liệu chính thức; bản build thật mở được `/tai-xe` khi tắt mạng. Không ổn thì viết service worker tay cho một trang này.
2. Viết `applyEvent` và test mọi chuyển trạng thái của SRS mục 6.
3. Tải chuyến kèm ảnh, kiểm tra sẵn sàng (vỏ app, dữ liệu, lưu bền), rồi mới cho "Bắt đầu".
4. Các màn `tx-*` theo wireframe; gọi điện, mở Google Maps, sao chép tọa độ.
5. GPS chỉ xin lúc xác nhận giao, chờ tối đa 5 giây; từ chối hoặc hết giờ thì vẫn lưu kèm lý do.
6. Không giao được: lý do, rồi mang về, giao lại hoặc hẹn ngày. Nhiều hóa đơn cùng điểm thì xác nhận từng tờ.
7. Đồng bộ có chờ tăng dần, một lượt tại một thời điểm dù mở nhiều tab; nút gửi tay.
8. Thêm hóa đơn khi đang đi cần có mạng. Đổi thứ tự thì làm được trên máy, có mạng mới lưu lên server: gửi hết hàng đợi trước, rồi mới lưu version mới.
9. Cảnh báo khi đăng xuất mà còn sự kiện chưa gửi; xóa dữ liệu trên máy 24 giờ sau khi tuyến đã đồng bộ xong.
10. Về kho và kết thúc chuyến: liệt kê tờ chưa làm, đồng ý thì về Chờ giao; server chỉ đóng khi máy không còn kết quả chờ gửi.
11. Sửa kết quả trong chuyến, nhắc chuyến quên kết thúc.
12. Bản mới của app chỉ kích hoạt khi không có chuyến đang đi; đổi cấu trúc IndexedDB phải giữ hàng đợi cũ.

## Success Criteria
- [ ] AC-08 đến AC-12 và AC-16 đạt; AC-07 với 10 điểm đã giao
- [ ] Playwright: tắt mạng, đóng trang, mở lại, giao 3 đơn, bật mạng, gửi 2 lần; server có đúng 3 kết quả
- [ ] Giả lập đầy bộ nhớ: màn hình báo chưa lưu, không báo thành công
- [ ] Hai máy báo kết quả trái nhau: không mất kết quả nào, tờ vào "Cần đối chiếu"
- [ ] Lặp lại các bài trên bằng iPhone và Android thật, app đã thêm vào màn hình chính

## Kết quả (02/01/2027)

Ba tiêu chí giữa (Playwright, đầy bộ nhớ, hai máy trái nhau) đã có test tự động và đạt. Test trình duyệt (`pnpm --filter @drms/web test:browser`) đi hết một chuyến 5 đơn trên bản production: mất mạng, đóng app, mở lại, giao 3 đơn, mỗi kết quả gửi 2 lần, server có đúng 3.

Khác với kế hoạch:
- Service worker viết tay, không dùng Serwist. Chỉ giữ một trang, và trang tự quyết lúc nào lấy bản mới, nên app không đổi bản giữa chuyến.
- Dữ liệu trên máy xóa ngay khi kết thúc chuyến, không chờ 24 giờ: lúc đó server đã có đủ.
- "Thêm hóa đơn" khi đang đi mở màn chọn hóa đơn sẵn có rồi quay lại, không nằm trong `/tai-xe`. Việc này luôn cần mạng, và trạng thái chuyến đã lưu trên máy.
- Màn chọn kết quả đúng của Admin dùng luôn để ghi hộ và sửa chuyến đã đóng (D4, D7).

Chưa làm được ở đây: thử trên iPhone và Android thật, app đã thêm vào màn hình chính (AC-08, AC-11 trên Safari).

## Risk Assessment
Phase rủi ro nhất. iOS không đồng bộ nền khi app đóng, nên luôn hiện rõ số kết quả chưa gửi.
