# DRMS: tech stack

Chốt với chủ dự án ngày 02/01/2027. Chỗ nào khác SRS thì tài liệu này được ưu tiên.

| Lớp | Chọn | Ghi chú |
|---|---|---|
| Web | Next.js, TypeScript, trên Vercel | Mobile-first cho cả kho và tài xế. Màn tài xế chạy ở client để dùng offline |
| API | Fastify, TypeScript, trên Render | Gói free ngủ sau 15 phút, thức dậy khoảng 1 phút; app gọi dậy khi mở |
| Database | Neon PostgreSQL | Tự ngủ, tự thức; gói free 1 GB mỗi dự án |
| Thứ tự giao | VIETMAP TSP v4 và Route v4 | Đã thử 30 điểm giao mỗi lượt; nhiều hơn thì chia đoạn. Google Routes là dự phòng khi không có key VIETMAP |
| Bản đồ | VIETMAP GL JS | Không vẽ đường của Google lên bản đồ này. MapLibre không đọc được ảnh bản đồ của VIETMAP |
| Dẫn đường | Google Maps URL từng điểm | Không cần key |
| Offline | Service worker, IndexedDB | Danh sách tuyến và hàng đợi kết quả |

## Khác SRS

- Không dùng Supabase, Mapbox, ma trận và solver riêng trong bản đầu (mục 11, 12).
- Một cách xếp duy nhất: nhanh nhất. Lùi ba mức ưu tiên Nhanh / Cân bằng / Tiết kiệm (FR-019).
- Phân quyền kiểm tra tại API. RLS (FR-002) là lớp chặn thứ hai, làm ở đợt 2.
- Đăng nhập bằng tên đăng nhập và mật khẩu, Admin đặt lại mật khẩu; chưa có khôi phục qua email (NFR-04).
- Đổi provider (FR-038) bằng biến môi trường, chưa có màn cài đặt.

## Ràng buộc

- Chặn cứng số giao dịch mỗi tháng trong API. VIETMAP tính TSP bằng số điểm, Route bằng số điểm chia 5 làm tròn xuống rồi cộng 1. Tra ngày 02/01/2027: tặng 60.000 giao dịch, sau đó 50 đồng mỗi giao dịch.
- Ảnh bản đồ tốn 1 giao dịch cho 25 ảnh và không nằm trong số app đếm.
- Không lưu lâu dài km, thời gian, đường vẽ.
- Web gọi API qua cùng tên miền (rewrite), để cookie đăng nhập hoạt động trên Safari.

## Cần kiểm tra trước khi chạy thật

- Hỏi VIETMAP: 60.000 giao dịch có làm mới mỗi tháng không, giới hạn mỗi ngày, số điểm tối đa, có cho lưu thứ tự điểm không.
- Số phút của VIETMAP trên đường nhỏ có vẻ cao hơn thực tế. So với một chuyến thật trước khi dựa vào giờ về.
- Vercel Hobby chỉ cho dùng cá nhân hoặc phi thương mại. Chủ dự án đã biết và chọn dùng.
- Render và Neon free không có cam kết uptime; cần cách sao lưu dữ liệu.
