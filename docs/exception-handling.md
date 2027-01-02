# DRMS: tình huống ngoại lệ và cách xử lý

Brainstorm 02/01/2027, dựa trên luồng đã duyệt và hai file KiotViet mẫu. Cột "Phase" trỏ tới [kế hoạch](../plans/270102-0037-drms-end-to-end-delivery/plan.md). Dấu **(?)** là mặc định tự chọn, chờ chủ dự án xác nhận.

## Nguyên tắc chung

1. Không tự xóa, không tự ghi đè, không im lặng bỏ qua. Mọi thứ bị bỏ qua đều có dòng báo.
2. Việc ngoài đường không bao giờ bị chặn vì mạng, GPS hay đăng nhập. Lưu trên máy trước, đối chiếu sau.
3. Hai nguồn nói khác nhau thì giữ cả hai và hỏi người, không lấy bản tới sau.
4. Lỗi phải nói việc cần làm tiếp.

## F. Lộ trình thay đổi khi đang chạy (quan trọng nhất)

Quy tắc chung:

- **Đang đi thì tính từ chỗ đang đứng, không tính lại từ kho.** Không có GPS thì tính từ điểm vừa giao, hoặc cho chọn điểm. Điểm đã giao không đụng tới; đích vẫn là kho.
- **Không tự đổi thứ tự.** App đề nghị, hiện so sánh (phút, km, giờ về kho), người lái bấm mới đổi. Lợi dưới 5 phút thì báo "Thứ tự hiện tại vẫn ổn".
- Đi đúng thứ tự thì tính lại hầu như ra y như cũ. Chỉ đề nghị tính lại khi có thay đổi: ghé khác thứ tự, bỏ điểm, thêm điểm, đứng lệch xa.
- Nút "Chỉ đường" luôn mở Google Maps từ chỗ đang đứng tới điểm kế, nên từng chặng không bao giờ tính từ kho.
- Giờ về kho = chạy xe + số điểm × phút dừng mỗi điểm (mặc định 7 phút, sửa được). Ghi "khoảng".

| # | Tình huống | Xử lý | Phase |
|---|---|---|---|
| F1 | **Xong điểm 1 đến 10 ở Tân Lạc, chuyển sang Lạc Sơn** | App hỏi "Tính lại từ đây?" khi lệch đường hoặc lệch thứ tự: lấy vị trí hiện tại, xếp các điểm còn lại, kết thúc ở kho. Hiện thứ tự cũ và mới cạnh nhau | 8 |
| F2 | **Còn 2 điểm siêu xa, muốn về sớm, mai giao** | Giao xong các điểm gần rồi "Hoàn thành chuyến sớm": đơn đã giao giữ nguyên, đơn chưa giao sang chuyến mới hoặc chuyến có sẵn | 8 |
| F3 | Điểm để lại đi đâu | Chọn: vào chuyến ngày mai có sẵn, tạo chuyến mới, hoặc về Chờ giao kèm ngày. Không tính là giao hỏng | 8 |
| F4 | Chuyến ngày mai đi hướng khác (Trong TP, Lương Sơn) | Cảnh báo lệch khu vực; gợi ý để Chờ giao, gom với các tờ Lạc Sơn khác cho chuyến sau | 8 |
| F5 | Một điểm bị để lại nhiều lần | Hiện "đã hoãn 2 lần" khi chọn hóa đơn | 8 |
| F6 | **Phải về trước một giờ nhất định** | Nhập giờ muốn về. Nếu không kịp, app đề nghị bỏ những điểm tốn nhiều thời gian nhất, đến khi kịp; người lái bỏ tích được | 8 |
| F7 | Một khách lẻ nằm quá xa, biết trước khi đi | Khi xếp đường, đánh dấu "điểm xa" kèm thời gian tốn thêm ước lượng, để quyết định bỏ ngay từ kho | 5 |
| F8 | Muốn xong hẳn khu này mới sang khu kia, trong khi app xếp xen kẽ | Gợi ý thêm "Đi hết từng khu": chọn khu đi trước, xếp trong từng khu, nối lại | 5 |
| F9 | Ghé khách khác thứ tự vì tiện đường | Ghi kết quả ở bất kỳ điểm nào; sau đó hỏi một lần "Tính lại từ đây?" | 6, 8 |
| F10 | Có khách phải giao trước, phần còn lại sao cũng được | Giữ điểm đó đầu tiên, xếp phần còn lại từ đó | 5, 8 |
| F11 | Khách nghỉ trưa, bảo lát quay lại | "Ghé lại sau": đưa xuống sau vài điểm hoặc cuối tuyến, rồi tính lại | 8 |
| F12 | Khách vắng buổi sáng, chiều về đi ngang | Điểm "giao lại" được xếp chung với đường về, không mặc định dồn hết xuống cuối | 8 |
| F13 | Kho gọi thêm đơn khi đang chạy | Thêm vào chuyến, tính lại từ đây; báo tốn thêm bao nhiêu trước khi nhận | 8 |
| F14 | Phải vòng về kho lấy thêm hàng | Về kho lấy hàng, thêm hóa đơn vào chuyến, app hỏi tính lại từ chỗ đang đứng | 8 |
| F15 | Đường bị cấm, sạt lở | Google Maps tự tìm đường vòng cho từng chặng. Không vào được cả khu thì chọn nhiều điểm và để hôm khác như F2. App không ép Google tránh một đoạn đường cụ thể | 8 |
| F16 | **Vùng núi mất sóng, không tính đường được** | Xếp tạm trên máy theo đường chim bay, bản đồ chỉ hiện số thứ tự, ghi "tạm tính". Để điểm lại hôm khác vẫn làm được nhưng không có số phút, km. Có sóng thì đề nghị tính lại | 8 |
| F17 | GPS tắt, sai, hoặc đứng trong nhà | Dùng điểm vừa giao; sai số trên 500 m thì hỏi lại | 8 |
| F18 | Không xuất phát từ kho | Đang đi thì tính từ chỗ đang đứng. Chuyến luôn kết thúc ở kho (chủ dự án chốt) | 8 |
| F19 | Đi qua đêm, sáng mai chạy tiếp | Chuyến vẫn mở; sáng hôm sau đi tiếp, lệch đường thì app hỏi tính lại | 8 |
| F20 | Bấm tính lại liên tục | Tối đa 2 lần hỏi đường mỗi lần bấm, 4 nếu còn trên 30 điểm; "Về trước giờ" tối đa 4. Cách nhau ít nhất 1 phút; vị trí và điểm không đổi thì dùng kết quả đang hiện | 8 |
| F21 | Tính lại khi còn kết quả chưa gửi | Gửi trước, rồi mới tính. Điểm đã giao trên máy không bao giờ bị xếp lại | 8 |
| F22 | Đổi xong thấy không ổn | Hoàn tác về thứ tự trước, không tốn lượt tính đường | 8 |

## A. Nhập hóa đơn và khách

| # | Tình huống | Xử lý | Phase |
|---|---|---|---|
| A1 | Khách mua tại quầy, đã cầm hàng về | Chủ dự án chốt: file xuất chỉ gồm tờ cần giao, không có bước lọc. Lỡ có thì bấm "Không cần giao" | 3 |
| A2 | Nhập lại cùng file, hoặc hai file chồng ngày | So theo Mã hóa đơn: đã có thì bỏ qua và báo số lượng | 3 |
| A3 | Hóa đơn bị hủy trên KiotViet sau khi đã nhập | Chờ giao: chuyển Đã hủy. Trong chuyến chưa đi: cảnh báo và gỡ khi người dùng đồng ý. Đang đi hoặc đã giao: chỉ cảnh báo, không tự đổi | 3, 4 |
| A4 | Hóa đơn bị sửa. Chưa rõ KiotViet giữ mã hay sinh mã mới (kiểu `HD000519.01`) | Cùng mã: cập nhật khi chưa đi. Mã có đuôi `.01`: hỏi "Đây là bản sửa của HD000519, thay tờ cũ?" | 3 |
| A5 | Khách lẻ, không có Mã khách hàng | Đưa vào "Cần xem", không tự tạo khách trống | 3 |
| A6 | Hóa đơn ghi người nhận, địa chỉ nhận khác khách mua | Tạo điểm giao thứ hai của khách; coi là chưa có tọa độ; không dùng tọa độ cửa hàng | 3 |
| A7 | Tạo tay trước, hôm sau Excel có cùng mã | Ghép vào tờ đã có. Khác khách thì hỏi | 3 |
| A8 | Khách đổi địa chỉ, số điện thoại trong file mới | Cập nhật hồ sơ; chuyến đã bắt đầu giữ bản chụp cũ | 3 |
| A9 | Link trong file mới khác tọa độ đang có | Hỏi giữ cái nào, hiện khoảng cách giữa hai điểm | 3 |
| A10 | Cột Ghi chú có chữ khác, nhiều link, link hỏng, link không có tọa độ | Lấy link Google Maps đầu tiên. Không có link thì lấy tọa độ viết thẳng, dạng `20.8245, 105.3391` hoặc `20°49'28.6"N 105°21'06.4"E`. Không đọc được thì đánh dấu chưa có tọa độ, phần chữ giữ làm ghi chú | 3 |
| A11 | Hàng trăm link rút gọn phải mở từng cái, mất mạng giữa chừng | Lưu khách trước, mở link sau theo từng nhóm, chạy tiếp được, hiện tiến độ | 3 |
| A12 | Excel làm mất số 0 đầu, ngày là số, file sai loại, thiếu cột | 9 số thì thêm 0 và báo; đổi ngày theo giờ Việt Nam; thiếu cột bắt buộc thì từ chối, nêu tên cột | 3 |
| A13 | Nhập nhầm file | Hoàn tác cả lần nhập, với tờ chưa vào chuyến | 3 |
| A14 | Hóa đơn cũ tồn đọng làm danh sách dài | Mặc định hiện 7 ngày gần nhất, có dòng "còn N tờ cũ hơn" | 3 |

## B. Quét

| # | Tình huống | Xử lý | Phase |
|---|---|---|---|
| B1 | **Kho sóng yếu, không mở được link rút gọn** | QR trên hóa đơn chính là link ở cột Ghi chú. App lưu nguyên link của khách nên so khớp ngay trên máy, không cần mạng. Chỉ link lạ mới phải mở | 4 |
| B2 | Hai khách chung một link hoặc ở sát nhau | Hiện cả hai kèm ảnh để chọn | 4 |
| B3 | Khách có nhiều hóa đơn chờ, tay chỉ cầm một tờ | Chỉ tích sẵn tờ cùng ngày; tờ cũ hơn để trống; nhắc so mã với tờ giấy | 4 |
| B4 | Quét lại tờ vừa quét | Báo "Đã có trong chuyến", không thêm lần nữa | 4 |
| B5 | Tờ đã giao hoặc đã hủy | Báo rõ ngày giao, người giao; không cho thêm | 4 |
| B6 | QR rách, mờ, tối, không có QR, không cho dùng camera | Đèn flash, chọn ảnh, hoặc "Chọn" theo mã | 4 |
| B7 | Quét mã chuyển khoản hoặc QR không liên quan | Chỉ sang mã bên phải | 4 |
| B8 | Gắn nhầm tọa độ lạ cho khách khác | Có Hoàn tác, lưu lịch sử tọa độ để quay lại | 4 |

## C. Soạn chuyến

| # | Tình huống | Xử lý | Phase |
|---|---|---|---|
| C1 | Hai người lấy cùng một hóa đơn cùng lúc | DB chỉ cho một người; người sau thấy "Dũng vừa lấy" | 4 |
| C2 | Chuyển hóa đơn từ chuyến khác | Chỉ khi chuyến kia chưa đi và là của mình, hoặc người bấm là Kho, Admin. Chuyến kia nhận thông báo | 4 |
| C3 | Chuyến soạn rồi bỏ quên, giữ hóa đơn không ai lấy được | Quá ngày giao thì nhắc: đổi ngày hoặc hủy. Kho, Admin hủy được | 4 |
| C4 | Hủy chuyến | Chưa đi: hóa đơn về Chờ giao. Đang đi: không hủy được, phải kết thúc | 4 |
| C5 | Còn khách chưa có tọa độ | Chưa xếp đường được; nêu tên khách và cách thêm | 4, 5 |
| C6 | Tọa độ đảo, ngoài Việt Nam, hoặc cách kho quá xa | Cảnh báo, đề nghị đổi lại; không tự sửa | 3, 5 |
| C7 | Trên 30 điểm | Không xếp đường, gợi ý tách chuyến theo khu vực | 5 |
| C8 | Thêm bớt hóa đơn sau khi đã xếp đường | Ghi "Đường đi đã cũ", bắt xếp lại trước khi đi | 5 |
| C9 | Dịch vụ tính đường lỗi, hết lượt, không có đường tới một điểm | Nêu điểm lỗi; cho tự xếp tay và vẫn đi được, ghi rõ "chưa tính đường" | 5 |
| C10 | Kho gọi thêm đơn khi đang đi | Chỉ người giữ chuyến thêm, khi có mạng, nằm cuối phần chưa giao, rồi xếp lại nếu muốn | 6 |
| C11 | Một người có hai chuyến trong ngày | Soạn bao nhiêu cũng được, chỉ một chuyến đang đi | 4, 6 |

## D. Trên đường

| # | Tình huống | Xử lý | Phase |
|---|---|---|---|
| D3 | Khách có hai tờ, nhận một | Xác nhận từng tờ | 6 |
| D4 | Bấm nhầm "Đã giao" | Hoàn tác ngay; sau đó sửa được đến khi kết thúc chuyến, giữ lịch sử. Kết thúc rồi thì Admin sửa | 6 |
| D6 | Hai máy báo kết quả khác nhau cho cùng một tờ | Giữ cả hai, tờ hiện "Cần đối chiếu", Admin chọn | 6 |
| D7 | Điện thoại hết pin, mất, hỏng | Đăng nhập máy khác để đi tiếp. Kết quả chưa gửi trên máy cũ sẽ mất: có bản in để đối chiếu, Admin ghi hộ có đánh dấu | 6, 7 |
| D8 | Đăng nhập hai máy cùng lúc | Cho phép; sự kiện trùng tự gộp, khác nhau thì D6 | 6 |
| D9 | Hết phiên đăng nhập khi mất mạng | Vẫn ghi được, khi có mạng mới yêu cầu đăng nhập; không xóa dữ liệu | 6 |
| D10 | Máy đầy, trình duyệt không lưu được | Báo "Chưa lưu được", giữ nguyên màn hình; không báo thành công giả | 6 |
| D11 | App cập nhật bản mới giữa chuyến | Chờ kết thúc chuyến mới đổi bản | 6 |
| D12 | Đồng hồ máy sai, không có GPS | Lưu cả giờ máy và giờ server; thiếu GPS vẫn xác nhận được | 6 |
| D14 | Xe không vào được, khách ra đầu ngõ nhận | Xác nhận giao như thường, hoặc lý do "Xe không vào được" | 6 |
| D15 | Muốn kết thúc khi còn điểm chưa làm | Liệt kê các tờ còn lại; đồng ý thì về Chờ giao | 6 |
| D16 | Quên kết thúc chuyến, qua ngày hôm sau | Nhắc khi mở app; phải kết thúc thì mới đi chuyến mới | 6 |
| D17 | Giao hỏng từ 3 lần | Hiện số lần và lý do cũ khi chọn vào chuyến | 6 |
| D18 | Hẹn ngày khác | Về Chờ giao kèm ngày hẹn, tới ngày thì nổi lên đầu | 6 |

## E. Hệ thống và con người

| # | Tình huống | Xử lý | Phase |
|---|---|---|---|
| E1 | Server free đang ngủ | Gọi dậy khi mở app, ghi "khoảng 1 phút". Phần đi giao đọc từ máy trước | 1, 6 |
| E2 | Gần hết lượt tính đường trong tháng | Chặn cứng trước mức tính tiền; vẫn xếp tay được | 5 |
| E3 | Hai người sửa cùng một chuyến hoặc một khách | Người lưu sau được báo đã có bản mới, không ghi đè | 3, 4 |
| E4 | Nhân viên nghỉ việc khi còn chuyến | Khóa tài khoản thì liệt kê chuyến đang mở để Kho, Admin xử lý | 2 |
| E5 | Ảnh cửa hàng quá lớn, mờ, nhầm khách | Nén trên máy còn khoảng 80 KB, bỏ vị trí gắn trong ảnh, thay hoặc xóa được | 3 |
| E6 | Mất dữ liệu trên gói free | Sao lưu hằng ngày, thử khôi phục thật | 7 |
| E7 | File khách có thông tin riêng (CCCD, ngân hàng, công nợ) | Chỉ đọc cột cần dùng ngay trên máy; các cột khác không gửi lên server | 3 |

## Không làm trong MVP

Chủ dự án chốt hệ thống không lo: giao nhầm, giao thiếu, giao bù, hàng hỏng, hàng trả lại, hàng chưa lên xe, ghi bù, nhận hộ, bàn giao giữa chừng, đối chiếu hàng về kho. Khách vắng, giao lại cuối tuyến và hẹn ngày vẫn có như wireframe đã duyệt.

Ngoài ra: thu tiền, số lượng từng mặt hàng, tự tách nhiều xe, theo dõi GPS liên tục, báo cho khách, cảnh báo tắc đường.
