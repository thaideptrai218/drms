# DRMS: hướng dẫn giao diện (chờ duyệt)

Ưu tiên điện thoại cho cả kho và tài xế. Nguồn chuẩn: `docs/wireframes/assets/app.css`.

- **Cột mốc** (`.km`) là hình cho mọi điểm giao: danh sách, bản đồ, màn tài xế. Không dùng hình ghim khác.
- **Màu theo biển báo:** xanh dương = đi / hành động chính; xanh lá = đã giao; vàng = cảnh báo, mất mạng; đỏ = chỉ điểm đang tới. Luôn kèm chữ hoặc biểu tượng.
- **Chữ:** Barlow; số và mã dùng Barlow Semi Condensed. Chữ thường 17px, phụ 15px, ô nhập từ 18px.
- **Nút:** mỗi màn một nút chính, nằm dưới cùng. Cao 58px; vùng chạm tối thiểu 44px.
- **Không dùng:** gradient, emoji, kéo-thả bắt buộc.
- **Lời:** nói việc cần làm, không dùng từ kỹ thuật. Lỗi phải kèm cách sửa.

## Hóa đơn, chuyến, khách

- Ba tab chung cho mọi người: Chuyến, Hóa đơn, Khách. Kho không gán người giao.
- Hóa đơn vào hệ thống bằng Excel KiotViet hoặc tạo tay. **Quét không tạo hóa đơn**, chỉ đưa hóa đơn đã có vào chuyến.
- Nhiều chuyến cùng lúc. Tên tự đặt theo ngày và khu vực, sửa được. Một hóa đơn chỉ ở một chuyến; muốn đổi thì bấm "Chuyển sang chuyến này".
- Quét QR: tọa độ -> khách -> hóa đơn chờ giao. Tọa độ lạ thì hỏi của khách nào, ưu tiên các hóa đơn thiếu tọa độ.
- Còn khách thiếu tọa độ thì chưa xếp đường được.
- Mỗi khách hiện đủ ảnh, tên, địa chỉ, điện thoại, tọa độ; thiếu thì ghi rõ.

## Sửa lộ trình

- Bản đồ và danh sách luôn cùng trên một màn hình; kéo bằng tay cầm bên phải dòng, phần còn lại của dòng vẫn cuộn bình thường.
- **Chỉ vẽ đường thật** do dịch vụ tính đường trả về, không nối thẳng các điểm. Chưa có đường thì chỉ hiện cột mốc đánh số; số km ghi "khoảng". **Xám** = đường của bản đang so sánh.
- Kéo, chạm, hoàn tác không tốn lượt tính đường. Thứ tự đã chốt luôn hiện đường thật; đoạn đã hỏi thì máy chủ nhớ 90 ngày, mở lại không tốn lượt. Màn tài xế tự tải những đoạn máy chưa có, mỗi đoạn một lần.
- Chưa tính lại thì chưa lưu được. Điểm đã giao bị khóa.
- Luôn có cách không cần kéo: chạm dòng rồi chọn Đầu tiên, Sớm hơn, Muộn hơn, Cuối cùng.

## Bản đồ

- Đoạn đang đi: xanh đậm, có mũi tên. Các đoạn sau: xanh nhạt. Đoạn đã qua: xám. Điểm đã xong: chấm xám.
- Chọn thứ tự trên bản đồ: chạm để đánh số, chạm lại để bỏ.
- Chuyến đang đi mở ra là cả tuyến. Xem chi tiết một điểm không làm đổi điểm đang tới.
- Danh sách dài có sẵn (tỉnh, xã) dùng ô xổ xuống lọc theo chữ gõ (`ComboField`), không dùng dãy nút.
- Chạm gần cột mốc nào (30 px) thì mở thẻ của khách đó, với việc làm được ngay. Cột mốc vẽ nhỏ, vùng chạm vẫn lớn.
- Bảng danh sách của tài xế kéo lên, kéo xuống được; tay cầm cũng là nút bấm. Tên VIETMAP luôn phải nhìn thấy.
- Vị trí của tài xế là chấm xanh, thành mũi tên khi biết hướng.

## Danh sách và trạng thái

- Trạng thái chuyến là nhãn màu (`.tag`), kết quả giao là chữ màu kèm biểu tượng (`.res`). Chuyến đang đi luôn có thanh tiến độ.
- Ở danh sách dài, nút nhập và tạo cuộn theo trang, ô tìm dính trên cùng (`.finder`). Bộ lọc là nút bên phải ô tìm, mở bảng trượt từ dưới lên (`components/ui/filter.tsx`), chỉ đổi khi bấm Áp dụng. Đang lọc thì nút tô xanh và có nhãn bấm để bỏ. Màn không có ô tìm thì đặt nút lọc ở góc phải tiêu đề. Không đặt hàng lọc ngang.
- Link nằm trong câu thông báo thì nằm cùng dòng với chữ. Ghi chú dùng ô nhiều dòng.
- Màn tài xế: thiếu ảnh thì ô ảnh thu nhỏ, để địa chỉ và điểm tiếp theo thấy được ngay.
- Kiểm tra ở khổ 360 px với dữ liệu mẫu: `pnpm --filter @drms/api demo`, rồi chạy web với `API_ORIGIN=http://127.0.0.1:4100` ở cổng 3100. Tài khoản `admin`, `kho`, `tuan`, `lan`, mật khẩu như trong bài test (`test-app.ts`).
