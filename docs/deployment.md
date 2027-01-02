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
| `BETTER_AUTH_SECRET` | Render | Bí mật, Render tự sinh. Đổi thì mọi người phải đăng nhập lại |
| `WEB_ORIGIN` | `render.yaml` | Địa chỉ web được phép ghi dữ liệu, cách nhau bằng dấu phẩy. Đổi tên miền thì sửa ở đây |
| `VIETMAP_API_KEY` | Render | Bí mật. Key dịch vụ của VIETMAP, dùng Route v4 và TSP v4. Thiếu hoặc bị từ chối thì vẫn xếp tay được |
| `GOOGLE_MAPS_SERVER_KEY` | Render | Bí mật, không bắt buộc. Chỉ dùng khi không có key VIETMAP; khi đó có km và phút nhưng không vẽ được đường lên bản đồ |
| `NEXT_PUBLIC_VIETMAP_TILE_KEY` | Vercel (production) | Key Tilemap, **khác** key dịch vụ. Ai mở web cũng thấy: giới hạn theo tên miền web. Thiếu thì app vẽ sơ đồ. Đổi xong phải deploy lại web |
| `NODE_ENV`, `NODE_VERSION` | `render.yaml` | |
| `API_ORIGIN` | Vercel (production, preview) | Địa chỉ API. Đổi xong phải deploy lại web |

Bản preview gọi chung API với bản chính nhưng chỉ xem được giao diện: địa chỉ preview không nằm trong `WEB_ORIGIN` nên không đăng nhập được.

Web có địa chỉ `/trang-thai` để xem API và database có trả lời không, không cần đăng nhập.

## Tạo quản trị đầu tiên

Chạy một lần trên máy của chủ dự án, sau khi API đã deploy. Lấy chuỗi kết nối ở Neon, không lưu vào file:

```powershell
$env:DATABASE_URL = Read-Host "Chuỗi kết nối Neon"
pnpm --filter @drms/api admin:create
Remove-Item Env:DATABASE_URL
```

Các tài khoản sau tạo trong app: Cài đặt, Tài khoản.

## Quay lại bản trước

- Web: Vercel, mục Deployments, chọn bản cũ, Instant Rollback.
- API: Render, mục Events, chọn bản cũ, Rollback. Migration không tự quay lại; cần viết migration mới để sửa.
- Database: Neon giữ lịch sử 6 giờ để khôi phục.

## Giới hạn gói free

API ngủ khi không có ai dùng, lần mở đầu có thể chờ khoảng 1 phút. Web hiện "Đang khởi động máy chủ" trong lúc đó.
