# Hướng dẫn cho kho và quản trị

## Mỗi sáng

1. Xuất danh sách hóa đơn từ KiotViet ra Excel.
2. Vào **Hóa đơn**, bấm **Nhập Excel**, xem trước từng dòng rồi xác nhận. Nhập lại cùng file không tạo tờ trùng.
3. Dòng ở mục **Cần trả lời** phải chọn cách xử lý; dòng ở mục **Cần xem** chỉ là cảnh báo.
4. Khách chưa có tọa độ thì chưa xếp đường được. Vào **Sổ khách**, mở khách, bấm **Tọa độ**: dán link Google Maps, nhập số, hoặc lấy vị trí điện thoại khi đang đứng ở cửa hàng. Ô Ghi chú của khách trong KiotViet cũng nhận cả hai: link Google Maps, hoặc tọa độ như `20.8245, 105.3391`. App đọc được khi nhập Excel và khi quét mã QR trên hóa đơn.

Khu vực không phải tạo tay. App giữ nguyên **Khu vực giao hàng** và **Phường/Xã** của KiotViet rồi tự nhận ra khu vực: lấy tên huyện; địa chỉ kiểu mới chỉ có tỉnh và xã thì app tra xã đó thuộc huyện cũ nào. Khách để trống cả hai thì chưa có khu vực, bổ sung trong **Sổ khách** hoặc trên KiotViet rồi nhập lại. Muốn gọi khu vực bằng tên khác: **Cài đặt, Khu vực**.

File khách có thêm cột **Link ảnh** (link ảnh khách trên KiotViet) thì app chép ảnh về cho khách chưa có ảnh. Giữ màn hình mở tới khi chép xong; lỡ thoát thì chọn lại đúng file đó để chép tiếp. File KiotViet xuất ra không có sẵn cột này.

File không phải từ KiotViet (kể cả CSV) vẫn nhập được: app hỏi cột nào là cột nào, rồi nhớ cho lần sau.

Nhập nhầm file: mở **Đã nhập gần đây**, chọn lần nhập rồi hoàn tác.

## Chuẩn bị chuyến

Tài xế tự tạo được chuyến. Kho tạo hộ thì chọn **Người giao**. Một tờ chỉ nằm trong một chuyến; lấy tờ từ chuyến khác thì người giữ chuyến đó thấy thông báo.

Trước khi xe đi, mở chuyến và bấm **Bản in dự phòng** cho tài xế mang theo, phòng khi điện thoại hỏng.

**Cài đặt, Lịch giao**: đặt khu vực nào giao thứ mấy, ngày nghỉ và ngày giao thêm. Khi tạo chuyến, app chỉ liệt kê khu vực đang có đơn chờ giao, và nhắc theo lịch nhưng không chặn.

## Trong ngày

- Mở chuyến để xem tờ nào đã có kết quả. Khi tài xế mất mạng, kết quả chỉ hiện sau khi điện thoại có mạng lại.
- **Cần đối chiếu** hiện ở đầu trang Chuyến khi hai kết quả trái nhau, hoặc kết quả gửi về sau khi chuyến đã đóng. Hỏi tài xế hoặc khách. Quản trị chọn kết quả đúng và ghi lý do.
- Điện thoại tài xế hỏng: quản trị nhập kết quả từ bản in trên trang từng tờ của chuyến.

## Cuối ngày

Ở trang Chuyến, bấm **Báo cáo**:

- Số **đã giao** đếm theo hóa đơn, không theo điểm. Khách có 3 tờ thì tính 3.
- Tờ đi hai chuyến chỉ tính một lần ở tổng, và lấy kết quả tốt nhất. Ở từng chuyến thì chuyến nào chở cũng tính.
- **Hẹn ngày khác** tính vào ngày của chuyến đã mang tờ đó đi.
- **Để hôm khác** là tài xế chủ động để lại, không phải giao hỏng nên tính riêng.

Muốn biết một tờ đã đi đâu: mở tờ đó trong **Hóa đơn**, xem **Lịch sử giao**: ai báo, lúc nào, máy chủ nhận lúc nào.

Bấm **Tải CSV** để mở báo cáo bằng Excel.

**Cài đặt, Lượt tính đường** cho biết tháng này đã dùng bao nhiêu. Hết lượt thì vẫn tự xếp thứ tự và đi giao bình thường.

Sự cố khác: xem `docs/runbook.md`.
