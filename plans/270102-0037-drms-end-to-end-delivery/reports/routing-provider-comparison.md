# So sánh nhà cung cấp tính đường

Đọc trang chính thức ngày 02/01/2027.

## Đã chọn: VIETMAP

Chủ dự án chốt ngày 02/01/2027, cho cả bản đồ, thứ tự giao và đường đi. Google Routes ở lại làm dự phòng khi không có key VIETMAP. Ba mức Nhanh, Cân bằng, Tiết kiệm (FR-019) vẫn chưa làm.

Đã thử bằng key thật với điểm bịa quanh Hòa Bình:

- TSP v4 xếp được 30 điểm giao trong một lần, đủ điểm, đúng kho đầu cuối. Route v4 đo được 32 điểm.
- 25 điểm: 158 km. Thứ tự tốt nhất tự tìm được là 162 km.
- Số phút có vẻ quá cao: 463 phút, trong khi dữ liệu OpenStreetMap cho 171 phút với quãng đường gần như nhau (159 km). Đường nhỏ không tên bị tính khoảng 5 km/giờ. Cần so với chuyến thật.
- Xe tải và ô tô cho cùng một đường ở các điểm đã thử.
- Xếp 25 điểm tốn 26 giao dịch, đo lại một thứ tự tốn 6. Trần mặc định trong app là 10.000 mỗi tháng.

Chưa rõ: 60.000 giao dịch tặng có làm mới mỗi tháng không, giới hạn mỗi ngày, số điểm tối đa, có được lưu thứ tự không. Phải hỏi VIETMAP.

Phần dưới là so sánh trước khi chọn.

## Vì sao cần nhà cung cấp khác

Google chỉ trả về một thứ tự theo cách của Google. Ba mức ưu tiên cần ma trận thời gian và km giữa mọi cặp điểm, rồi app tự xếp. Chuyến 30 điểm cộng kho là 31 × 31 = 961 ô mỗi lần tính.

| | Miễn phí mỗi tháng | Số lần tính chuyến 30 điểm | Giá khi vượt | Ghi chú |
|---|---|---|---|---|
| Google Route Matrix | 10.000 ô | khoảng 10 | 5 USD/1.000 ô | Đang dùng Compute Routes: 5.000 lượt miễn phí |
| Mapbox Matrix | 100.000 ô | khoảng 104 | 2 USD/1.000 ô | Tối đa 25 điểm mỗi lần gọi nên phải ghép nhiều lần. Bản đồ web miễn phí 50.000 lượt mở |
| Goong (Việt Nam) | Không có, chỉ tặng 100 USD khi đăng ký | Chưa tính được | 2,5 USD/1.000 lượt | Trang giá không nói ma trận tính theo lượt hay theo ô, không có giá Trip |
| openrouteservice | Chưa xác nhận | Chưa xác nhận | | Trang gói dịch vụ không đọc được. Chưa rõ có cho dùng thương mại |

## Chưa rõ

- Mapbox: có được lưu kết quả và có bắt buộc vẽ trên bản đồ Mapbox không. Điều khoản chung không nói, phải đọc PDF Product Terms.
- Chất lượng đường núi Hòa Bình của Mapbox và Goong: chưa đo. Chỉ chuyến thật mới trả lời được (AC-20).

## Đề xuất

1. Đi thử thật với Google trước. Nếu thứ tự của Google đã đủ tốt thì bỏ FR-019 và FR-038, không thêm gì.
2. Nếu cần ba mức: chọn Mapbox, vì mức miễn phí đủ khoảng 4 lần tính mỗi ngày. Đọc Product Terms trước khi viết code.
3. Không tự chuyển nhà cung cấp khi hết lượt; quản trị phải bật.

Nguồn: [Mapbox](https://www.mapbox.com/pricing.md), [giới hạn Mapbox Matrix](https://docs.mapbox.com/api/navigation/matrix.md), [Google](https://developers.google.com/maps/billing-and-pricing/pricing), [Goong](https://goong.io/pricing-plans/), [openrouteservice](https://giscience.github.io/openrouteservice/hosted-api-restrictions)
