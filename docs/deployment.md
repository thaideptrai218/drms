# Triển khai

| Phần | Dịch vụ | Địa chỉ |
|---|---|---|
| Web | Vercel Hobby, project `drms`, thư mục `apps/web` | https://drms-ten-nu.vercel.app |
| API | Render free, Singapore, service `drms-api` | https://drms-api-uvvn.onrender.com |
| Database | Neon free, Singapore, project `drms`, PostgreSQL 18 | Chuỗi kết nối chỉ nằm trên Render |

Các địa chỉ Vercel khác (preview, `drms-git-main-...`) đòi đăng nhập Vercel. Chỉ gửi người dùng địa chỉ web ở bảng trên.

## Cách deploy

1. Tạo nhánh, mở pull request vào `main`. Không push thẳng `main` được.
2. CI phải đạt đủ `lint`, `typecheck`, `test`, `build` thì mới squash merge được.
3. Sau khi merge, Vercel tự build web. Render được cấu hình tự build API khi CI của `main` đạt, và chạy migration ngay trong lúc build.

Nếu Render không tự build: mở service `drms-api`, chọn Manual Deploy.

## Biến môi trường

| Biến | Ở đâu | Ghi chú |
|---|---|---|
| `DATABASE_URL` | Render | Bí mật. Không ghi vào repo |
| `NODE_ENV`, `NODE_VERSION` | `render.yaml` | |
| `API_ORIGIN` | Vercel (production, preview) | Địa chỉ API. Đổi xong phải deploy lại web |

Bản preview dùng chung API và database với bản chính, nên đừng thử dữ liệu hỏng ở đó.

## Quay lại bản trước

- Web: Vercel, mục Deployments, chọn bản cũ, Instant Rollback.
- API: Render, mục Events, chọn bản cũ, Rollback. Migration không tự quay lại; cần viết migration mới để sửa.
- Database: Neon giữ lịch sử 6 giờ để khôi phục.

## Giới hạn gói free

API ngủ khi không có ai dùng, lần mở đầu có thể chờ khoảng 1 phút. Web hiện "Đang khởi động máy chủ" trong lúc đó.
