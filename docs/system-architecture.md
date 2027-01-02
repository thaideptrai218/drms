# Kiến trúc

```
Điện thoại, máy tính ── web (Next.js, Vercel) ── /api/* rewrite ── API (Fastify, Render) ── PostgreSQL (Neon)
                                                                         └── VIETMAP Route, TSP (chỉ gửi tọa độ)
        └── ảnh bản đồ ── VIETMAP
```

Ngoài ảnh bản đồ của VIETMAP, và ảnh khách trên KiotViet lúc nhập Excel, trình duyệt chỉ nói chuyện với tên miền web; API đứng sau rewrite để Safari giữ cookie. Triển khai: `docs/deployment.md`.

## Nguyên tắc

- **Quyền kiểm ở server.** Mỗi route khai báo `config.access`, thiếu thì server không khởi động. Người dùng được đọc lại từ database ở mỗi lần gọi, nên khóa tài khoản có tác dụng ngay.
- **Database chặn lần hai (RLS).** `withActor` mở giao dịch, đổi sang vai `drms_app` và ghi tên người dùng vào đó. Không có tên thì không thấy dòng nào. Bảng mới phải có policy, thiếu thì test báo. Quyền của vai được cấp sau mỗi lần migrate (`db/app-role.ts`).
- **Kết quả giao chỉ thêm, không sửa.** `delivery_events` giữ mọi lần báo. Kết quả của một tờ trong một chuyến là sự kiện `applied` cuối cùng. Sửa sai là thêm một sự kiện có lý do.
- **Trái nhau thì người quyết.** Kết quả trái với kết quả đã có, hoặc đến khi chuyến đã đóng, được ghi lại và đánh dấu cần đối chiếu, không tự đè.
- **Chia tờ vào chuyến lần lượt.** Mọi việc quyết định tờ nào ở chuyến nào khóa dòng của tổ chức trước (`takeTurns`), và chỉ mục duy nhất chặn một tờ ở hai chuyến.
- **Chuyến chỉ lưu thứ tự điểm.** Km, phút và đường vẽ của từng đoạn nằm riêng ở `road_legs`, theo cặp tọa độ, 90 ngày. Hỏi dịch vụ tính đường chỉ khi có đoạn chưa biết (`routing/known-roads.ts`). Mỗi lần gọi trừ số giao dịch vào trần tháng trước khi gửi.

## Khi mất mạng

`/tai-xe` là một trang riêng, service worker giữ sẵn trang đó. Trước khi đi, máy tải chuyến vào IndexedDB (`apps/web/lib/offline`).

1. Bấm kết quả: ghi vào máy trước, màn hình đổi ngay.
2. Có mạng: gửi lần lượt theo thứ tự. Mỗi sự kiện có id do máy đặt, nên gửi lại không tính hai lần.
3. Máy chủ xác nhận rồi mới coi là đã gửi.
4. Thứ tự mới của chuyến gửi sau các kết quả. Nếu máy khác đã đổi trước, app hỏi tài xế.

Không có mạng thì thứ tự và giờ về được ước lượng theo đường chim bay, luôn ghi là tạm tính.

## Báo cáo

Tính thẳng từ `trip_invoices` và `delivery_events` mỗi lần mở, không có bảng tổng hợp để lệch.
