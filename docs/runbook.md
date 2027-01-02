# Vận hành

Cách triển khai và biến môi trường nằm ở [deployment.md](deployment.md).

## Sao lưu

GitHub Actions, quy trình **Backup** chạy lúc 02:17 mỗi đêm (giờ Việt Nam). Chủ nhật 02:47 sao lưu thêm ảnh cửa hàng. Mỗi bản dữ liệu được khôi phục thử ngay trong lúc chạy; khôi phục hỏng thì quy trình báo lỗi và GitHub gửi email.

| Loại | Giữ bao lâu |
|---|---|
| Dữ liệu, không có ảnh | 30 ngày |
| Ảnh cửa hàng | 14 ngày, tức 2 bản gần nhất |

File được mã hóa bằng [age](https://github.com/FiloSottile/age). GitHub chỉ giữ khóa công khai, tức là khóa để đóng. **Mất khóa riêng thì không mở được bản nào.**

### Bật lần đầu

Chưa làm đủ 4 bước thì quy trình báo lỗi mỗi đêm "There is NO backup".

1. Cài age trên máy của chủ dự án: `winget install FiloSottile.age`.
2. Tạo khóa: `age-keygen -o drms-backup.key`. Lệnh in ra khóa công khai, bắt đầu bằng `age1`. Cất file `drms-backup.key` ở hai nơi ngoài GitHub, ví dụ trình quản lý mật khẩu và một USB.
3. GitHub, repo `drms`, Settings, Secrets and variables, Actions:
   - Secret `BACKUP_DATABASE_URL`: chuỗi kết nối Neon, loại **direct** (không có `-pooler`).
   - Variable `BACKUP_AGE_RECIPIENT`: khóa công khai.
4. Repo đang **public**: ai có tài khoản GitHub cũng tải được file sao lưu, dù không mở được nếu thiếu khóa. Vì vậy quy trình từ chối chạy. Chọn một:
   - Chuyển repo sang private. Gói free của GitHub khi đó không còn chặn push thẳng vào `main`.
   - Chấp nhận, rồi đặt variable `BACKUP_IN_PUBLIC_REPO` là `yes`.

Xong thì vào Actions, Backup, Run workflow, chạy thử `data` rồi `photos`.

GitHub tự tắt lịch chạy của repo public sau 60 ngày không có commit. Có email báo; vào Actions bấm bật lại.

### Khôi phục

Làm thử một lần trước khi dùng chính thức, sau đó mỗi 3 tháng.

1. Cài công cụ: `winget install PostgreSQL.PostgreSQL.18` (cần `psql`, `pg_restore` trong PATH) và age. Chạy các lệnh dưới trong Git Bash.
2. Tải bản mới nhất: GitHub, Actions, Backup, chọn lần chạy, mục Artifacts. Giải nén ra file `.age`.
3. Neon: tạo một database **trống** mới. Không bao giờ khôi phục đè lên database đang dùng; script cũng từ chối.
4. Chạy:

```bash
export AGE_KEY_FILE=/duong/dan/drms-backup.key
read -rs TARGET_URL && export TARGET_URL   # dán chuỗi kết nối của database trống
bash scripts/restore-backup.sh drms-data.tar.gz.age drms-photos.tar.gz.age
unset TARGET_URL
```

Script so số dòng từng bảng với lúc sao lưu và báo nếu lệch. Muốn dùng database này thật: đổi `DATABASE_URL` trên Render rồi bấm **Manual Deploy**. Lần deploy đó chạy migration và cấp lại quyền cho vai `drms_app`; thiếu bước này mọi màn đều báo lỗi.

### Hết chỗ

Báo "more than 400 MB": vào Actions, Backup, xóa các bản ảnh cũ, hoặc giảm `retention-days` trong `.github/workflows/backup.yml`.

## Khi có sự cố

| Tình huống | Làm gì |
|---|---|
| App chờ lâu lúc mở | API free đang dậy, khoảng 1 phút. Xem `/trang-thai` |
| Tài xế báo "Chưa gửi được" | Kết quả nằm trên máy của họ. Có mạng, mở app là tự gửi. Dặn đừng đăng xuất, đừng xóa dữ liệu trình duyệt |
| Điện thoại hỏng hoặc mất giữa chuyến | Đăng nhập máy khác, mở chuyến là đi tiếp. Kết quả máy cũ chưa gửi thì mất: hỏi người giao, rồi quản trị mở chuyến, bấm bút cạnh hóa đơn để ghi hộ kèm lý do |
| "Hóa đơn cần đối chiếu" ở danh sách chuyến | Hai kết quả trái nhau hoặc gửi về muộn. Hỏi người giao, quản trị chọn kết quả đúng |
| Nhân viên nghỉ việc, mất máy | Cài đặt, Tài khoản: khóa tài khoản. Mọi máy bị đăng xuất |
| Hết lượt tính đường hoặc bị từ chối | Vẫn xếp tay và đi được. Xem key và số giao dịch còn lại trong trang quản lý của VIETMAP |
| Bản mới bị lỗi | Mục "Quay lại bản trước" trong deployment.md |

## Trước chuyến thử đầu tiên

- [ ] Sao lưu chạy được, đã khôi phục thử một lần
- [ ] Nhập tọa độ kho, xe, mức tiêu hao, giá nhiên liệu trong Cài đặt
- [ ] Chủ dự án đồng ý việc tên, số điện thoại, địa chỉ khách nằm ở Neon, Render, Vercel (nước ngoài), và tọa độ gửi cho VIETMAP
- [ ] In bản dự phòng của chuyến, mang theo
- [ ] Vẫn ghi theo cách cũ song song

Ghi lại sau chuyến: điểm sai vị trí, đường xe không vào được, số giao dịch VIETMAP đã dùng, số phút chạy thật so với app, số phút dừng thật mỗi điểm.
