# DRMS: tech stack

Chốt với chủ dự án ngày 02/01/2027. Chỗ nào khác SRS thì tài liệu này được ưu tiên.

| Lớp | Chọn | Ghi chú |
|---|---|---|
| Web | Next.js, TypeScript, trên Vercel | Mobile-first cho cả kho và tài xế. Màn tài xế chạy ở client để dùng offline |
| API | Fastify, TypeScript, trên Render | Gói free ngủ sau 15 phút, thức dậy khoảng 1 phút; app gọi dậy khi mở |
| Database | Neon PostgreSQL | Tự ngủ, tự thức; gói free 1 GB mỗi dự án |
| Thứ tự giao | Google Routes API, Compute Routes, `optimizeWaypointOrder` | Tối đa 25 điểm giữa mỗi lượt; 26 đến 30 điểm chia 2 đoạn nối nhau |
| Bản đồ | Google Maps JavaScript | Dữ liệu Routes không được dùng cùng bản đồ khác |
| Dẫn đường | Google Maps URL từng điểm | Không cần key |
| Offline | Service worker, IndexedDB | Danh sách tuyến và hàng đợi kết quả |

## Khác SRS

- Không dùng Supabase, Mapbox, ma trận và solver riêng trong bản đầu (mục 11, 12).
- Google ưu tiên thời gian, có xét quãng đường và số lần rẽ. Lùi ba mức ưu tiên Nhanh / Cân bằng / Tiết kiệm (FR-019).
- Phân quyền kiểm tra tại API. RLS (FR-002) là lớp chặn thứ hai, làm ở đợt 2.
- Đăng nhập bằng tên đăng nhập và mật khẩu, Admin đặt lại mật khẩu; chưa có khôi phục qua email (NFR-04).
- Provider thứ hai (FR-038) để đợt 2, vẫn tách sau interface.

## Ràng buộc

- Chặn cứng số lượt gọi Google trong API; đặt thêm quota ở Google Cloud. Mức miễn phí tra ngày 02/01/2027: 5.000 lượt Compute Routes Pro và 10.000 lượt mở bản đồ mỗi tháng.
- Không lưu lâu dài km, thời gian, polyline từ Google.
- Web gọi API qua cùng tên miền (rewrite), để cookie đăng nhập hoạt động trên Safari.

## Cần kiểm tra trước khi chạy thật

- Google có cho lưu thứ tự điểm để dùng offline không.
- Giá thực tế của lượt tối ưu có trên 10 điểm: tài liệu chưa nói rõ.
- Vercel Hobby chỉ cho dùng cá nhân hoặc phi thương mại. Chủ dự án đã biết và chọn dùng.
- Render và Neon free không có cam kết uptime; cần cách sao lưu dữ liệu.
