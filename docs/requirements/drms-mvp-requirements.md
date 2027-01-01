# DNA HOÀNG NGUYÊN — DELIVERY ROUTE MANAGEMENT SYSTEM (DRMS)

## ĐẶC TẢ YÊU CẦU NGƯỜI DÙNG VÀ YÊU CẦU CHỨC NĂNG — MVP

| Thuộc tính | Giá trị |
| - | - |
| Mã tài liệu | DNA-DRMS-SRS-001 |
| Phiên bản | 1.0 |
| Ngày | 01/01/2027 |
| Chủ dự án | Công ty TNHH DNA Hoàng Nguyên |
| Độc giả | Product Owner, BA, UI/UX, Developer, QA, người triển khai và vận hành |
| Trạng thái | Baseline bàn giao phát triển; các điểm cần xác minh trước go-live tại mục 19 |
| Phạm vi | Web app quản lý khách hàng, đơn giao, tuyến, điều phối và giao hàng |
| Ngôn ngữ giao diện | Tiếng Việt |

> **Cách đọc:** MUST = bắt buộc nghiệm thu MVP; SHOULD = đề xuất triển khai nếu khả thi, có thể lùi sau pilot; LATER = ngoài MVP. Các giới hạn kỹ thuật, công thức mặc định, màn hình, cách phân quyền chi tiết và nhà cung cấp là đề xuất thiết kế để dev triển khai; không mặc nhiên là yêu cầu nghiệp vụ đã được chủ dự án phê duyệt. Những điều cần xác nhận không được tự động suy diễn thành dữ liệu thực.

---

## 1. Bối cảnh nghiệp vụ và mục tiêu

DNA Hoàng Nguyên có kho xuất phát tại khu vực Hòa Bình, tỉnh Phú Thọ. Mỗi ngày/ca xe trả hàng cho một khu vực đã lên lịch, thường có 20–30 đơn, kết thúc hành trình quay về kho. Vị trí khách hàng phân bố hỗn hợp: nhiều khách tập trung cùng xã/thị trấn, một số nằm rải rác và xa cụm. Nhân viên đi ô tô, có thể lựa chọn các phương tiện khác nhau. Thiết bị sử dụng gồm máy tính, iPhone và Android.

Quy trình hiện tại:

1. Kho in hóa đơn/phiếu xuất kho. Trên phiếu có thông tin khách hàng và QR chứa đường dẫn Google Maps đến vị trí khách.

2. Nhân viên quét QR bằng điện thoại và mở từng vị trí riêng.

3. Tự nhớ hoặc sắp xếp các địa chỉ; ứng dụng Google Maps thường không đáp ứng một lộ trình gồm 20–30 điểm dừng. phải tự xếp lộ trình trong google map tối đa 10 điểm mỗi lần giao xong đơn thì xóa điểm rồi thêm điểm mới.

4. Sau khi giao xong, nhân viên quay về kho.

**Vấn đề:** Tốn thời gian gom điểm và sắp xếp tuyến, có thể đi vòng/quay đầu nhiều, khó kiểm soát tiến độ, dữ liệu vị trí chưa được tái sử dụng hiệu quả.

**Mục tiêu:** Từ 20–30 phiếu giấy hoặc dữ liệu Excel, tạo danh sách giao theo thứ tự hợp lý, hiển thị tuyến trên web, điều hướng từng điểm bằng Google Maps, ghi nhận trạng thái và sử dụng được danh sách khi mất Internet.

**Kết quả nghiệp vụ mong muốn:**

- Giảm thao tác thủ công khi chuẩn bị tuyến, hạn chế nhập lại thông tin khách quen.

- Giảm thời gian, quãng đường và chi phí năng lượng ước tính so với thứ tự nhập đơn hoặc tuyến thủ công.

- Theo dõi rõ số đơn đã giao và chưa giao; không làm mất đơn giao thất bại.

- Đảm bảo một hệ thống nhỏ, chi phí vận hành thấp, có khả năng mở rộng nhiều nhân viên/xe.

- Không cam kết phần trăm tiết kiệm hay tuyến tối ưu tuyệt đối trước khi thử nghiệm dữ liệu thực tế.

### 1.1 Thuật ngữ

| Từ | Ý nghĩa |
| - | - |
| Customer | Hồ sơ khách hàng/cửa hàng, có thể có nhiều địa điểm giao |
| Order | Một đơn giao/phiếu xuất kho; không phải quản lý toàn bộ nghiệp vụ bán hàng |
| Stop | Điểm ghé giao, có thể gộp nhiều đơn cùng điểm giao đã xác nhận |
| Route | Tuyến được gán cho một xe và một người giao trong ngày, có điểm bắt đầu/kết thúc |
| Depot | Kho xuất phát và quay về |
| Region | Khu vực giao theo lịch cấu hình |
| Matrix | Ma trận khoảng cách/thời gian đường bộ có hướng giữa các điểm |
| Solver | Bộ tìm thứ tự điểm giao; không đồng nghĩa với bản đồ hoặc công cụ dẫn đường |
| PWA | Web có thể thêm lên màn hình chính, hỗ trợ dữ liệu offline theo khả năng trình duyệt |
| POD | Bằng chứng giao: xác nhận thao tác, thời điểm và GPS nếu có quyền |
| Provider | Nhà cung cấp bản đồ/định tuyến, có hạn mức và điều khoản riêng |

## 2. Phạm vi và giới hạn MVP

### 2.1 Trong phạm vi (MUST)

- Quản trị người dùng theo ba vai trò; nhân viên kho là vai trò nghiệp vụ, không bắt buộc tuyển thêm.

- Quản lý hồ sơ khách hàng, địa điểm giao, đơn hàng; tìm kiếm và tái sử dụng tọa độ.

- Nhập bằng quét QR camera/ảnh, dán URL, nhập thủ công và import XLSX/CSV có xem trước.

- Cấu hình kho, khu vực, lịch khu vực, phương tiện, thông số năng lượng và người giao.

- Lập tuyến 20–30 đơn, một xe/nhân viên/tuyến, kho đi và về; tương lai hỗ trợ nhiều tuyến.

- Tính theo chi phí đường thực tế từ provider; tối ưu đa tiêu chí; xem bản đồ, thứ tự, số km/thời gian/chi phí năng lượng ước tính.

- Thay đổi thứ tự thủ công, tính lại các điểm chưa giao, công bố tuyến cho người giao.

- Giao hàng bằng Google Maps URLs từng điểm, nghĩa là để google map chỉ đường. còn lên lộ trình thì là để hệ thống này.

- Xác nhận giao, ghi thời gian và GPS nếu cấp quyền; xử lý thất bại/hoãn/giao lại.

- Lưu tuyến và thao tác trạng thái offline, đồng bộ khi có mạng.

- Báo cáo số đơn đã giao, chưa giao và phân loại chưa giao; lịch sử tuyến cơ bản.

- Tách provider routing và bản đồ qua adapter có ít nhất hai phương án cấu hình; không tự chuyển sang dịch vụ mất phí khi chưa được phép.

### 2.2 Ngoài phạm vi MVP (LATER)

- Tích hợp KiotViet trực tiếp, tự động nhập phiếu từ API/webhook; MVP chuẩn bị external IDs và cơ chế import trước.

- Thu tiền/COD, công nợ, hóa đơn điện tử, quản lý giá bán, tồn kho, nhập/xuất hàng hóa chi tiết, kế toán.

- Theo dõi GPS liên tục, giám sát xe thời gian thực, geofencing, ảnh/chữ ký POD.

- Tự động tối ưu đội xe nhiều xe đồng thời, ràng buộc tải trọng từng đơn, khung giờ khách nhận, tự phân vùng động.

- Tích hợp dẫn đường từng ngã rẽ trong web, tự xây bản đồ, mua dữ liệu giao thông thời gian thực.

- Báo cáo chi phí nhiên liệu thực tế, KPI hiệu suất nâng cao, hệ thống đặt hàng/bán hàng.

- Đồng bộ hoàn toàn trong nền khi trình duyệt đóng trên mọi thiết bị; tải sẵn bản đồ nền offline không phải cam kết MVP.

## 3. Vai trò, trách nhiệm và phân quyền

### 3.1 Actors

- **Admin / Quản trị viên**: quản lý nhân viên, nhà cung cấp, ngân sách, cấu hình kho/xe/lịch, tất cả đơn và tuyến; xử lý xung đột; xem báo cáo; audit.

- **Warehouse / Nhân viên kho (điều phối)**: số hóa phiếu xuất kho, đối chiếu mã đơn với QR, kiểm tra tọa độ, tìm/tạo khách, chuẩn bị danh sách theo ngày, chọn xe/người giao, tối ưu và phát hành tuyến, theo dõi đối soát trạng thái. Không có quyền quản lý API key, ngân sách, tài khoản hoặc giả xác nhận giao hàng.

- **Driver / Nhân viên giao hàng**: xem tuyến và khách được giao, tải về trước xuất phát, điều hướng, ghi nhận kết quả và lý do, đề nghị/thực hiện đổi thứ tự các điểm còn lại trong tuyến của mình, quay về kho; không nhìn toàn bộ danh bạ khách.

- **External systems**: Supabase Auth/Postgres, routing/map providers, ứng dụng Google Maps; KiotViet sau này.

Một người có thể kiêm Admin và Warehouse. Không dùng chung mật khẩu giữa nhân viên. RBAC phải kiểm tra ở backend/RLS, không chỉ ẩn nút frontend.

### 3.2 Ma trận quyền đề xuất

| Tác vụ | Admin | Kho | Driver |
| - | - | - | - |
| Tạo/vô hiệu hóa tài khoản, phân vai | Có | Không | Không |
| Cấu hình kho, vùng, lịch, xe, hạn mức, provider | Có | Xem và chọn | Xem xe/tuyến gán |
| Hồ sơ khách/địa điểm | CRUD, lưu trữ | Tạo/sửa/xem, không xóa lịch sử | Xem tối thiểu khách trong tuyến mình |
| Import/scan/huỷ đơn chưa giao | Có | Có | Không |
| Tạo/tính/duyệt/phát hành tuyến | Có | Có | Không |
| Gán xe, nhân viên | Có | Có | Không |
| Xem tuyến | Tất cả | Tất cả thuộc phạm vi công việc | Chỉ tuyến được gán |
| Đổi thứ tự còn lại/tối ưu lại | Có | Có | Có trên tuyến của mình khi online |
| Xác nhận giao/thất bại | Sửa ngoại lệ có lý do & audit | Chỉ xem | Có, trên tuyến mình |
| Đồng bộ trạng thái offline | Xử lý xung đột | Theo dõi | Gửi sự kiện của mình |
| Báo cáo, xuất CSV | Có | Có | Chỉ tiến độ tuyến mình |

Nếu không muốn driver tự tối ưu do kiểm soát chi phí, Admin có thể tắt quyền reoptimize của driver; driver vẫn được báo ngoại lệ/đề nghị thay đổi. Đây là quy tắc mặc định đề xuất.

## 4. User Requirements (UR)

| ID | User requirement | Tiêu chí thành công | Priority |
| - | - | - | - |
| UR-01 | Là Admin, tôi muốn nhân viên có tài khoản và quyền theo đúng trách nhiệm. | Driver không đọc/sửa được tuyến người khác. | MUST |
| UR-02 | Là nhân viên kho, tôi muốn lưu và tìm hồ sơ khách quen. | Tái sử dụng tọa độ đã xác minh, có lịch sử đơn. | MUST |
| UR-03 | Là nhân viên kho, tôi muốn nhập đơn bằng QR/URL, thủ công và Excel. | Nhập 30 đơn, thấy lỗi/trùng trước khi xác nhận. | MUST |
| UR-04 | Là Admin/kho, tôi muốn cấu hình lịch khu vực và chọn kho, xe, lái xe theo ngày. | Tuyến chọn đúng ngày/khu vực/xe/driver, khởi hành và quay về kho. | MUST |
| UR-05 | Là kho, tôi muốn tự tính thứ tự 20–30 đơn, cân bằng thời gian, km và năng lượng. | Tuyến bao phủ mọi điểm hợp lệ, có ước tính và nguồn dữ liệu. | MUST |
| UR-06 | Là kho/driver, tôi muốn thấy toàn tuyến trên bản đồ, thứ tự và điều hướng từng khách. | Web hiển thị đủ điểm; Google Maps mở đích chính xác. | MUST |
| UR-07 | Là kho/driver, tôi muốn thay đổi thứ tự và tính lại các điểm chưa giao. | Điểm đã giao không bị đảo hay mất, có phiên bản tuyến. | MUST |
| UR-08 | Là driver, tôi muốn đánh dấu giao thành công nhanh, lưu thời gian/GPS nếu có quyền. | Kết quả được ghi một lần, GPS thiếu không chặn giao. | MUST |
| UR-09 | Là driver, tôi muốn xử lý khách không nhận: bỏ qua, giao cuối tuyến, hẹn ngày khác. | Đơn không bị coi là giao thành công hoặc mất khỏi lịch sử. | MUST |
| UR-10 | Là driver, tôi muốn xem danh sách và ghi nhận kết quả khi mất mạng. | Khởi động lại web offline vẫn có tuyến đã tải và hàng đợi; đồng bộ sau. | MUST |
| UR-11 | Là Admin/kho, tôi muốn biết số đơn đã và chưa giao. | Báo cáo theo ngày/tuyến, chưa giao có phân loại; không đếm trùng. | MUST |
| UR-12 | Là Admin, tôi muốn kiểm soát chi phí và có thể đổi provider. | Xem ước tính sử dụng, giới hạn quota, không gọi lặp ngoài ý muốn. | MUST |
| UR-13 | Là Admin, tôi muốn hệ thống chuẩn bị mở rộng nhiều xe/người giao. | Mô hình tuyến không hardcode một nhân viên/xe/kho; MVP mỗi tuyến một xe/người. | MUST |
| UR-14 | Là doanh nghiệp, tôi muốn tích hợp KiotViet sau này. | Schema external ID và import idempotent, chưa gọi API KiotViet thật. | MUST (chuẩn bị), LATER (tích hợp) |

## 5. Functional Requirements (FR)

Mọi FR dưới đây mặc định MUST trừ khi ghi khác. Mỗi FR phải có ít nhất một kiểm thử chấp nhận.

### A. Tài khoản và danh mục

| ID | Chức năng và yêu cầu hệ thống | UR |
| - | - | - |
| FR-001 | Đăng nhập email/mật khẩu (hoặc phương thức Auth được duyệt), đăng xuất, đổi/khôi phục mật khẩu; không đăng ký công khai. Admin mời/tạo tài khoản, tắt tài khoản, phân vai; session hết hạn hợp lý. | UR-01 |
| FR-002 | Xác thực và phân quyền server-side; truy vấn driver giới hạn theo route assignment; khóa bảng dữ liệu bằng RLS, không cấp quyền sửa vai trò từ client; audit tạo/sửa/huỷ và thay đổi phân công. | UR-01,13 |
| FR-003 | CRUD kho: mã, tên, địa chỉ, lat/lng, trạng thái; mặc định DUY NHẤT một kho đang sử dụng, có thể cấu hình thêm sau; không tự giả định tọa độ kho. | UR-04,13 |
| FR-004 | CRUD vùng/lịch giao theo tên nội bộ, ngày cụ thể hoặc quy tắc lặp, ngoại lệ ngày nghỉ; tên địa danh cũ có thể dùng làm nhãn nghiệp vụ, không hardcode đơn vị hành chính. | UR-04 |
| FR-005 | CRUD xe: biển số/mã, kiểu xe, nhiên liệu/điện, mức tiêu hao, đơn giá năng lượng, tải trọng/kích thước/khối lượng xe nếu biết, profile routing, trạng thái. Xe không hoạt động không được gán. | UR-04,05,13 |

### B. Khách hàng và đơn

| ID | Chức năng và yêu cầu hệ thống | UR |
| - | - | - |
| FR-006 | Tạo, sửa, tìm, lưu trữ khách; trường mã, tên, số điện thoại, địa chỉ tùy chọn, khu vực, ghi chú; danh sách có tìm kiếm theo mã/tên/sđt và lọc khu vực. Hiện lịch sử đơn. | UR-02 |
| FR-007 | Mỗi khách có một hoặc nhiều địa điểm giao (mặc định một), lưu lat/lng độc lập địa chỉ, nguồn, ngày xác minh, ghi chú lối vào. Pin trên bản đồ được người có quyền xác nhận/chỉnh. Chỉ lưu dữ liệu có quyền sử dụng. | UR-02 |
| FR-008 | Chuẩn hóa sđt dưới dạng chuỗi giữ số 0 đầu; gợi ý trùng theo mã/điện thoại/tọa độ nhưng không auto merge (cùng sđt có thể nhiều khách, cùng tọa độ có nhiều đơn). | UR-02,03 |
| FR-009 | Tạo/sửa đơn: mã phiếu/đơn bắt buộc duy nhất theo nguồn, khách, sđt, điểm giao, ngày, vùng, nguồn nhập, ghi chú; snapshot tên/sđt/vị trí tại lúc chốt tuyến. Không có cột tiền thu. | UR-02,03 |
| FR-010 | Quét QR liên tục qua camera HTTPS với quyền camera, hoặc tải ảnh QR; mỗi lần đọc xem trước URL, lat/lng, tên/mã đơn nhập/đối chiếu riêng vì QR chỉ chứa vị trí; có chế độ dán URL và nhập lat/lng. | UR-03 |
| FR-011 | Parser hỗ trợ URL Google Maps chứa tọa độ rõ ràng, URL rút gọn có kiểm soát, URL thiếu tọa độ hoặc place ID phải yêu cầu pin/xác minh hoặc dùng API hợp lệ nếu được bật; không scrape nội dung Google Maps, không lấy tâm bản đồ thay vị trí khách. | UR-03 |
| FR-012 | Kiểm tra định dạng: lat [-90,90], lng [-180,180], hữu hạn, đúng thứ tự, cảnh báo vị trí lệch vùng/kho và tọa độ trùng; cần xác minh trước khi phát hành; không im lặng loại đơn lỗi. | UR-03,05 |
| FR-013 | Import XLSX/CSV theo template, cho mapping cột và preview từng dòng; lưu sđt dạng string; báo lỗi theo dòng; phát hiện mã trùng, cho sửa hoặc bỏ qua rõ ràng, xác nhận nhập các dòng hợp lệ; không tạo đơn trùng khi nhập lại file. | UR-03,14 |
| FR-014 | Danh sách đơn theo ngày/vùng/trạng thái; chọn nhiều đơn phù hợp để lập tuyến; được huỷ trước khi giao có lý do; đơn đã chốt tuyến chỉ sửa qua luồng điều chỉnh có audit. | UR-03,04 |
| FR-015 | Gắn external_system, external_order_id, external_customer_id nullable trong schema/mapping; import không ghi đè trạng thái giao đã hoàn tất. KiotViet connector thực tế không nằm trong MVP. | UR-14 |

### C. Lập và tối ưu tuyến

| ID | Chức năng và yêu cầu hệ thống | UR |
| - | - | - |
| FR-016 | Tạo tuyến draft từ các đơn hợp lệ, chọn ngày/vùng/kho/xe/driver; cảnh báo đơn sai vùng hoặc đã gán tuyến khác; không ghi vào tuyến khác khi không có chủ ý. | UR-04,13 |
| FR-017 | Gộp nhiều đơn cùng địa điểm giao thực tế nếu kho xác nhận, vẫn giữ từng mã và trạng thái đơn; không gộp chỉ vì vị trí tọa độ giống nhau. | UR-03,05 |
| FR-018 | Ước tính số phần tử matrix, chi phí/quota và provider trước khi gọi; lấy dữ liệu đường bộ có hướng, chia batch theo giới hạn, xác định cạnh không đi được; backend xử lý timeout/429/5xx có retry giới hạn và idempotency. | UR-05,12 |
| FR-019 | Tối ưu tuyến khép kín kho → tất cả stop hợp lệ → kho, dùng thời gian/khoảng cách/chi phí năng lượng theo xe và trọng số cấu hình; hiển thị baseline, kết quả, mục tiêu, thông số, nhãn ước tính và cảnh báo. | UR-05 |
| FR-020 | Không phát hành tuyến khi có stop chưa xác minh, thiếu đường ghé bắt buộc hoặc chưa có phương án cho xe hạn chế. Khi provider không đạt, hiển thị lỗi và cho lập/chỉnh tuyến thủ công với nhãn rõ, không giả lập thành tuyến theo đường bộ. | UR-05,12 |
| FR-021 | Bản đồ online hiển thị kho và 20–30+ điểm được đánh số, fit bounds, trạng thái, đường polyline giao thông nếu có hợp lệ; tuyến danh sách luôn dùng được, đường nối thẳng nếu dùng phải ghi rõ chỉ sơ đồ minh họa. | UR-06 |
| FR-022 | Chỉnh thứ tự bằng kéo-thả và nút lên/xuống; kiểm tra mọi stop đúng một lần, không đổi điểm đã hoàn thành, giữ kho là điểm kết thúc; tính lại ước tính khi online theo provider, không gọi API trên mỗi sự kiện kéo. | UR-07 |
| FR-023 | Tối ưu lại phần chưa giao từ vị trí hiện tại (GPS có quyền hoặc driver chọn điểm gần nhất hợp lệ) đến kho, giữ phần lịch sử đã hoàn thành; hiển thị preview, so sánh và xác nhận phiên bản mới. Không thay đổi lịch offline chưa đồng bộ. | UR-07 |
| FR-024 | Phát hành tuyến sau khi kiểm tra đủ dữ liệu, gán xe/driver, tạo version và snapshot; thông báo tuyến có cập nhật; từ chối thao tác phiên bản cũ nhưng bảo toàn sự kiện offline hợp lệ, có cơ chế xung đột. | UR-04,07,13 |
| FR-025 | Một đơn không được gán vào nhiều tuyến active; một xe/người không bị gán trùng ca đang hoạt động. Đóng tuyến hoặc hủy draft đúng quyền; nếu có ngoại lệ chưa giao cần đối soát trước khi đóng. | UR-04,13 |

### D. Thực hiện giao hàng

| ID | Chức năng và yêu cầu hệ thống | UR |
| - | - | - |
| FR-026 | Màn hình driver mobile hiển thị tuyến được gán, tiến độ, khách tiếp theo, mã đơn, số điện thoại, ghi chú và danh sách toàn tuyến; tùy chọn mở đơn khác trong phần chưa giao. | UR-06 |
| FR-027 | Nút “Điều hướng” tạo Google Maps Directions URL từ lat/lng của điểm tiếp theo, origin bỏ trống để Maps xác định vị trí; hỗ trợ iOS/Android có app hoặc browser; có nút sao chép tọa độ/URL nếu không mở được. | UR-06 |
| FR-028 | Bấm “Đã giao” rồi xác nhận đúng mã đơn; lưu event_id UUID, actor, thời điểm thiết bị/thời điểm server, GPS lat/lng/accuracy nếu người dùng cho phép, cờ trạng thái đồng bộ; chuyển sang đơn/stop còn lại. Nếu nhiều đơn cùng stop, không tự hoàn tất tất cả. | UR-08 |
| FR-029 | Xin GPS đúng thời điểm thao tác, không tracking liên tục. Nếu bị từ chối, timeout hoặc không có tín hiệu thì lưu lý do GPS_UNAVAILABLE/GPS_DENIED, vẫn cho xác nhận giao, hiện không có GPS. | UR-08 |
| FR-030 | Giao thất bại: phải chọn lý do (khách vắng, đổi hẹn, đường không vào được, khác) và hành động: SKIP (bỏ qua trong ca), RETRY_END (giao lại cuối tuyến), RESCHEDULE (hẹn ngày khác, bắt buộc ngày). Lưu từng lần thử, không coi thất bại là thành công. | UR-09 |
| FR-031 | RETRY_END chỉ thêm/lập lại thứ tự stop còn cần giao trước kho, giữ cùng order_id và lịch sử; khi hẹn ngày khác lưu lịch mới, đưa đơn về danh sách chờ đúng ngày nhưng giữ kết quả lịch sử tuyến cũ. | UR-09 |
| FR-032 | Khi không còn stop cần giao trong ca, hiển thị “Quay về kho” và nút Google Maps; driver xác nhận đã về kho/kết thúc ca. Đơn chưa giao vẫn được báo cáo. | UR-04,09,11 |

### E. Offline, báo cáo và cấu hình provider

| ID | Chức năng và yêu cầu hệ thống | UR |
| - | - | - |
| FR-033 | PWA giữ app shell và snapshot tuyến đã tải thành công trong IndexedDB, chỉ dữ liệu của driver hiện tại; nút “Tải tuyến offline” và kiểm tra sẵn sàng trước khi rời kho. | UR-10 |
| FR-034 | Offline xem điểm, thứ tự, liên hệ, tọa độ, ghi giao/thất bại/hẹn lại; enqueue event bền vững theo UUID, đánh dấu “chờ đồng bộ”; không tự gọi tối ưu từ provider offline. | UR-10 |
| FR-035 | Khi mở lại web/có mạng, đồng bộ outbox theo thứ tự, có retry có backoff và nút thủ công; chỉ xóa event sau server ACK. Sự kiện lặp không tạo kết quả lặp; conflict có UI và Admin xử lý, không last-write-wins. | UR-10 |
| FR-036 | Báo cáo số đơn duy nhất theo ngày/tuyến/driver: tổng đơn ban đầu, đã giao, chưa giao (chờ/đã bỏ qua/giao lại/hẹn ngày khác); route progress và chi tiết trạng thái. Không cộng số stop thay số đơn. | UR-11 |
| FR-037 | Lịch sử sự kiện và audit cơ bản, export CSV báo cáo theo quyền (SHOULD), không yêu cầu thống kê nhiên liệu thực tế. | UR-11 |
| FR-038 | Cấu hình provider: Mapbox hoặc Google, profile xe, hạn mức, trạng thái bật/tắt; interface tách matrix/geometry/map renderer; mỗi route version dùng nguồn nhất quán. Có ít nhất hai adapter khả dụng qua cấu hình và kiểm thử contract, API live của từng provider chỉ bật sau kiểm tra quyền/chi phí. | UR-12 |
| FR-039 | Theo dõi usage riêng theo provider/SKU: số matrix elements, directions requests, số map loads ước lượng, giới hạn/thời điểm reset; Admin cấu hình trần chi phí, yêu cầu xác nhận trước khi dùng phương án trả phí và khi vượt soft limit. Hạn mức ứng dụng hard stop với tính toán mới khi vượt cap. | UR-12 |
| FR-040 | Không gửi tên/sđt/mã đơn/gps POD tới routing provider; chỉ tọa độ cần thiết và profile; chính sách lưu trữ nguồn dữ liệu, map render, attribution, offline theo điều khoản đã được kiểm tra. | UR-02,10,12 |

## 6. Business Rules và state machine

| ID | Quy tắc |
| - | - |
| BR-01 | Route xuất phát/kết thúc ở kho đã chọn; nếu đang giao và reoptimize, bắt đầu từ vị trí hiện tại và kết thúc cùng kho. |
| BR-02 | Khu vực theo lịch do doanh nghiệp cấu hình; không mặc định các ngày ví dụ là lịch thật hay tự chuyển vùng vì thuật toán. |
| BR-03 | Mỗi route chứa một assigned_driver_id và vehicle_id, có planned_date, region_id, version; schema không giới hạn toàn hệ thống chỉ một xe. |
| BR-04 | 20–30 là tải thiết kế thường ngày, không là giới hạn Google Maps; đề xuất giới hạn MVP 30 điểm khách (có thể nhiều hơn 30 đơn do gộp), cảnh báo nếu vượt và không cắt bỏ âm thầm. |
| BR-05 | Đơn hợp lệ có mã, khách, số điện thoại, lat/lng, ngày giao, vùng; khi QR không chứa tên/mã/sđt nhân viên phải bổ sung từ phiếu giấy hoặc dữ liệu nhập. |
| BR-06 | Giao/biên bản dựa trên order_id; stop là nhóm điểm; không phát sinh mới order khi retry/reschedule. |
| BR-07 | Đã giao không được sửa bằng nút thông thường; Admin sửa sai qua event correction có lý do và lịch sử. Không xóa cứng customer/order đang tham chiếu. |
| BR-08 | Kho/driver chỉnh phần chưa giao được phép, lưu version; một sự kiện offline đúng quyền, đúng lần giao có thể hợp lệ dù version cũ, nếu order không còn được giao phải conflict. |
| BR-09 | Không mặc định xe tải có thể đi mọi tuyến ô tô. Profile thực tế, biển báo, tải trọng/kích thước, giờ cấm và đường địa phương cần kiểm tra; driver không thao tác web khi đang điều khiển xe. |
| BR-10 | GPS tùy quyền; timestamp thiết bị có thể sai, server ghi received_at, giữ cả hai để đối soát. |
| BR-11 | Cấu hình giá năng lượng (VND/lít hoặc VND/kWh), tiêu hao trên 100 km; chỉ là ước tính, không phải chi phí thực tế, không tính phí cầu đường nếu chưa có dữ liệu. |
| BR-12 | Không dùng API trả phí hoặc tự fallback có phí ngoài trần do Admin đặt. Không hứa 0 đồng vĩnh viễn. |
| BR-13 | Mọi tọa độ lưu dài hạn phải có nguồn, quyền sử dụng hợp lệ. Chỉ lưu lịch sử nghiệp vụ thuộc doanh nghiệp; không lưu bulk API matrix/polyline/tiles trái điều khoản. |
| BR-14 | Múi giờ Asia/Ho_Chi_Minh, lưu timestamp UTC, hiển thị ngày giờ Việt Nam; khi reschedule thống kê ngày theo lần giao/route snapshot. |

### State machine

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> READY: Kiểm tra đủ dữ liệu
  READY --> IN_ROUTE: Phát hành tuyến
  IN_ROUTE --> DELIVERED: Xác nhận đã giao
  IN_ROUTE --> FAILED_SKIP: Bỏ qua trong ca
  IN_ROUTE --> RETRY_PENDING: Giao cuối tuyến
  RETRY_PENDING --> DELIVERED
  RETRY_PENDING --> FAILED_SKIP
  RETRY_PENDING --> RESCHEDULED
  IN_ROUTE --> RESCHEDULED: Hẹn ngày mới
  RESCHEDULED --> READY: Đến lịch mới / chuẩn bị lại
  FAILED_SKIP --> READY: Kho bố trí lần giao mới
  DRAFT --> CANCELLED
  READY --> CANCELLED
```

Các trạng thái trên là trạng thái nghiệp vụ hiện hành của đơn. Kết quả của từng lần giao lưu độc lập trong delivery_attempts/events, vì đơn đã RESCHEDULED hôm nay có thể READY ngày mai. Stop COMPLETED nếu mọi đơn tại stop đã kết thúc lần ghé hoặc đã đưa vào lần ghé mới; route không tự DONE chỉ vì đủ thứ tự. Route lifecycle: DRAFT → PLANNED → PUBLISHED → IN_PROGRESS → RETURNING → COMPLETED; CANCELLED trước/trong ca chỉ qua quyền Admin và xử lý đơn còn lại. Việc replan tạo version mới, không xóa event cũ.

## 7. Luồng nghiệp vụ chính và Use Cases

```mermaid
flowchart TD
  A[Kho scan QR / nhập Excel / nhập thủ công] --> B[Kiểm tra và đối chiếu khách - đơn - tọa độ]
  B --> C{Dữ liệu hợp lệ?}
  C -- Không --> B
  C -- Có --> D[Chọn ngày, vùng, kho, xe, driver]
  D --> E[Ước tính quota / lấy matrix]
  E --> F[Tối ưu và xem bản đồ]
  F --> G[Kho xác nhận và phát hành]
  G --> H[Driver tải tuyến offline tại kho]
  H --> I[Google Maps đến khách]
  I --> J{Kết quả?}
  J -- Đã giao --> K[Lưu event]
  J -- Thất bại --> L[Bỏ qua / giao cuối tuyến / hẹn ngày]
  L --> K
  K --> M{Còn điểm?}
  M -- Có --> I
  M -- Không --> N[Điều hướng về kho]
  N --> O[Đóng tuyến và báo cáo]
```

| Use case | Trigger & tiền điều kiện | Main flow | Ngoại lệ / hậu điều kiện |
| - | - | - | - |
| UC-01 Nhập đơn | Kho đã đăng nhập; có phiếu giấy/Excel | Scan/dán/import → parser → ghép khách → nhập trường thiếu → preview → lưu | Trùng mã báo rõ; QR lỗi nhập thủ công; chưa xác minh vẫn DRAFT không được lập tuyến |
| UC-02 Lập tuyến | Có đơn READY, kho/xe/driver active | Chọn đơn → chọn ngữ cảnh → xem quota → gọi matrix → giải → xem kết quả → điều chỉnh → phát hành | API lỗi giữ draft; stop không có đường xử lý bằng xác minh/đổi profile/loại khỏi tuyến có lý do và vẫn nằm danh sách chưa xử lý; không tuyên bố đã tối ưu |
| UC-03 Bắt đầu giao | Driver được gán, có internet ở kho | Mở tuyến → tải snapshot → kiểm tra sẵn sàng offline → start | Không tải được báo chưa sẵn sàng, đề xuất xuất/in danh sách được phép; không mất dữ liệu |
| UC-04 Điều hướng và giao | Driver đã start, chọn đơn/stop | Bấm dẫn đường → Maps → dừng xe an toàn → quay về web → xác nhận → next | Maps không mở: copy tọa độ; GPS bị từ chối vẫn lưu; offline lưu outbox |
| UC-05 Giao thất bại | Đang giao, biết order_id | Chọn lý do → skip/retry cuối/hẹn ngày → xác nhận → next | Hẹn thiếu ngày không lưu; retry không duplicate; ngày lịch khác phải được kho xử lý |
| UC-06 Chỉnh/tối ưu lại | Tuyến có điểm chưa giao, online | Đồng bộ event → lấy version mới → chọn điểm bắt đầu → preview → xác nhận | Conflict version/điểm đã giao xuất hiện báo thay đổi; quota hết dùng thủ công hoặc chờ |
| UC-07 Offline sync | Outbox có event, mạng trở lại | Refresh auth online → gửi từng event theo thứ tự → ACK → cập nhật trạng thái → xóa ACK | 401 yêu cầu đăng nhập lại, giữ event; 409 vào conflict; lỗi mạng backoff + retry thủ công |
| UC-08 Đóng ca | Các điểm đã xử lý hoặc có ngoại lệ | Nút về kho → driver xác nhận → báo cáo ngày | Event chưa sync thì UI chỉ báo kết thúc cục bộ; server hoàn tất sau đối soát, không tự mất sự kiện |

## 8. Yêu cầu giao diện và trải nghiệm

Responsive desktop/tablet/mobile, văn bản tiếng Việt, dễ thao tác khi đứng giao hàng, nút tối thiểu khoảng 44px, không phụ thuộc kéo-thả trên mobile.

| Trang/route frontend | Người dùng | Nội dung chính |
| - | - | - |
| /login | Tất cả | Đăng nhập, báo lỗi, khôi phục |
| /dashboard | Admin/kho | Số đơn hôm nay, đã giao/chưa giao, trạng thái tuyến, truy cập nhanh |
| /customers | Admin/kho | Tìm kiếm, lọc, thêm/sửa, vị trí, lịch sử đơn |
| /orders | Admin/kho | Danh sách, ngày/vùng, trạng thái, chọn tạo tuyến |
| /orders/import | Admin/kho | Camera, ảnh, URL, Excel, preview và lỗi theo dòng |
| /routes/new | Admin/kho | Chọn đơn, kho, xe, người giao, trọng số, quota, tối ưu |
| /routes/\:id | Theo quyền | Bản đồ toàn tuyến, danh sách đánh số, ước tính, đổi thứ tự, version, phát hành |
| /driver/today | Driver | Tiến độ, tải offline, khách tiếp theo, trạng thái kết nối, nút điều hướng |
| /driver/stops/\:id | Driver | Tên, sđt, mã đơn, tọa độ, ghi chú, giao/không giao, GPS |
| /reports | Admin/kho | Ngày/tuyến, tổng đơn, đã giao/chưa giao; chi tiết ngoại lệ |
| /settings | Admin | Users, kho, xe, vùng/lịch, provider, quota, cấu hình |

Wireframe màn hình driver:

```text
┌──────────────────────────────────┐
│ Tuyến hôm nay • [Khu vực]        │
│ 12/30 đơn đã giao     [Online]   │
│ [Tải offline ✓]   [2 chờ sync]   │
├──────────────────────────────────┤
│ ĐIỂM TIẾP THEO  • 13             │
│ Nhà sách/khách ...               │
│ Đơn: PXK-...      [Gọi điện]     │
│ [MỞ GOOGLE MAPS]                 │
│ [ĐÃ GIAO] [KHÔNG GIAO ĐƯỢC]      │
├──────────────────────────────────┤
│ Danh sách điểm • Xem bản đồ      │
│ 14 ...          Chưa giao        │
│ 15 ...          Chưa giao        │
│ ...                              │
└──────────────────────────────────┘
```

UI có loading/empty/error/partial/offline/conflict, xác nhận trước thao tác trạng thái, không hiển thị “đã đồng bộ” khi chưa có ACK. Offline map nền không được đảm bảo, vẫn phải hiển thị tọa độ và thứ tự từ danh sách. Không hiển thị khoảng cách/kết quả giả như dữ liệu thật. Dashboard dùng số đơn (không phải stop).

## 9. Data Requirements – PostgreSQL

Kiểu UUID PK mặc định; numeric/float hợp lệ cho tọa độ (WGS84/EPSG:4326), check range. PostGIS là tùy chọn, không bắt buộc để giải bài toán 30 điểm. created_at, updated_at, created_by và active/archived_at phù hợp cho bảng nghiệp vụ. Tách PII và provider data. Tiếp cận tối thiểu: một tổ chức, có org_id để giới hạn quyền và mở rộng nếu cần.

| Entity | Trường cốt lõi | Ràng buộc |
| - | - | - |
| profiles / user_roles | user_id (Auth), org_id, full_name, role, active | Một người có thể nhiều role, server cấp role |
| customers | id, org_id, customer_code, name, phone, address, region_id, notes, external_system, external_id | unique(org_id, customer_code); external ID unique theo nguồn nếu có |
| customer_locations | id, customer_id, address, latitude, longitude, source_type, source_ref, verified_at/by, notes, is_default, active | pin được xác minh, không lưu API-derived coordinate lâu hơn điều khoản |
| warehouses | id, org_id, code, name, address, lat, lng, active | unique code; vị trí do Admin xác nhận |
| regions | id, org_id, code, name, description, active | Nhãn vùng do doanh nghiệp định nghĩa |
| delivery_schedules | id, region_id, weekday/date, active, override_date | Cấu hình lịch thực tế, hỗ trợ ngoại lệ |
| vehicles | id, org_id, code, plate, type, energy_type, consumption_per_100km, energy_price_vnd, dimensions/weight nullable, profile, active | cost fields đơn vị phù hợp; không dùng giá mặc định giả |
| orders | id, org_id, order_code, source, external_order_id, customer_id, location_id, planned_date, region_id, status, qr_safe_url, notes | unique(org_id, source, order_code); mã đơn từ phiếu; source IDs nullable |
| delivery_routes | id, org_id, planned_date, region_id, departure_warehouse_id, return_warehouse_id, vehicle_id, assigned_driver_id, status, current_version_id | active vehicle/driver conflict check |
| route_versions | id, route_id, version_no, provider, travel_profile, solver_version, objective_config, input_hash, created_by, created_at, data_quality, warning_flags | unique(route_id, version_no); chỉ business data được phép lưu; metrics/geometry khi license cho phép |
| route_stops | id, route_version_id, stable_stop_id, sequence, type, customer_location_id, lat/lng_snapshot, status | unique(version, sequence); stable ID qua version; depot start/end |
| stop_orders / assignments | stop_id, order_id, attempt_id, contact_snapshot, order_snapshot | điểm có nhiều đơn; active assignment duy nhất mỗi order |
| delivery_attempts | id, order_id, route_id, stable_stop_id, attempt_no, outcome, reason, next_date, occurred_at, received_at, gps_id nullable | unique(order_id, attempt_no) hoặc transaction equivalent |
| delivery_events | event_id UUID, attempt_id, route_id, order_id, client_route_version, actor_id, type, device_time, server_time, gps_lat/lng/accuracy/status, payload, sync_state | unique(event_id); append-only correction |
| routing_usage | id, provider, sku, request_id, count, estimate_cost, request_status, created_at | log usage, không lưu raw matrix hay token |
| audit_logs | id, actor_id, entity_type/id, action, safe_diff, reason, occurred_at | append-only, không log PII dư thừa |
| provider_settings | org_id, provider, enabled, priority, profile, daily/monthly caps, paid_allowed | key thật trong server secrets, không DB/client public |

```mermaid
erDiagram
  CUSTOMERS ||--o{ CUSTOMER_LOCATIONS : has
  CUSTOMERS ||--o{ ORDERS : places
  CUSTOMER_LOCATIONS ||--o{ ORDERS : destination
  REGIONS ||--o{ DELIVERY_SCHEDULES : schedules
  WAREHOUSES ||--o{ DELIVERY_ROUTES : depot
  VEHICLES ||--o{ DELIVERY_ROUTES : assigned
  PROFILES ||--o{ DELIVERY_ROUTES : drives
  DELIVERY_ROUTES ||--o{ ROUTE_VERSIONS : versions
  ROUTE_VERSIONS ||--o{ ROUTE_STOPS : contains
  ROUTE_STOPS ||--o{ STOP_ORDERS : groups
  ORDERS ||--o{ STOP_ORDERS : assigned
  ORDERS ||--o{ DELIVERY_ATTEMPTS : attempts
  DELIVERY_ATTEMPTS ||--o{ DELIVERY_EVENTS : events
```

### Dữ liệu nhập Excel mẫu (giả lập, không phải tọa độ thật đã xác minh)

```csv
order_code,customer_code,customer_name,phone,address,region,delivery_date,latitude,longitude,maps_url,notes
PXK-DEMO-001,KH-DEMO-001,Cua hang mau,0900000000,Dia chi mau,Khu vuc mau,2027-01-05,20.8000,105.3300,,Du lieu test
```

- Bắt buộc order_code, customer_name, phone, planned date/region (có thể chọn chung tại import) và lat/lng hoặc URL có tọa độ xác định hoặc mã khách có vị trí đã xác minh.

- File import dùng mã khách nếu có; không tự tạo khách trùng theo tên. Nếu location chưa rõ, đưa vào hàng lỗi cần xác minh.

- Không nhận macro file, xử lý kiểu dữ liệu/escape khi xuất CSV, giới hạn file đề xuất 5 MB/1000 dòng, chỉ preview và commit trên người có quyền.

## 10. QR và Google Maps integration

### 10.1 QR parser

- QR chứa link vị trí, không chứa mặc định mã đơn/tên/sđt; mỗi lần scan gắn vào form phiếu xác định.

- Hỗ trợ dạng có tọa độ tường minh như:

  - `https://www.google.com/maps?q=20.8000,105.3300`

  - `https://www.google.com/maps/search/?api=1&query=20.8000%2C105.3300`

  - `https://www.google.com/maps/dir/?api=1&destination=20.8000%2C105.3300`

- URL `/@lat,lng,zoom` có thể chỉ là tâm map; URL có place ID hay nhiều cặp tọa độ không tự suy ra điểm giao. Hướng dẫn mở link/nhập pin đã xác minh; nếu API chuyển đổi được phép, ghi rõ nguồn và chính sách.

- Link `maps.app.goo.gl` hoặc dạng rút gọn chỉ được resolve server-side nếu URL redirect cho phép lấy đích thật; allowlist host cụ thể, HTTPS, giới hạn redirect/size/timeout, kiểm tra mỗi redirect và DNS/IP để chống SSRF, không gọi private/loopback/link-local, không gửi cookie/auth; không crawl HTML Google.

- Không làm theo thao tác/JS nhúng trong QR; không mở URL lạ tự động. Nếu không parse được, hiển thị lỗi và cho dán tọa độ hoặc chọn điểm thủ công.

- Dùng QR decoder đa trình duyệt như ZXing (@zxing/browser), hoặc giải pháp tương đương; không phụ thuộc hoàn toàn BarcodeDetector. Camera chỉ hoạt động sau quyền, HTTPS; có fallback ảnh/upload.

### 10.2 Google Maps URLs (dẫn đường từng khách)

```ts
function googleMapsUrl(lat: number, lng: number) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) ||
      lat < -90 || lat > 90 || lng < -180 || lng > 180)
    throw new Error("INVALID_COORDINATE");
  const params = new URLSearchParams({
    api: "1",
    destination: `${lat},${lng}`,
    travelmode: "driving",
    dir_action: "navigate"
  });
  return `https://www.google.com/maps/dir/?${params}`;
}
```

Gắn thành liên kết được nhấn trực tiếp (\<a> / onClick); không bắt browser tự chuyển app không có user gesture. Origin bỏ trống; nếu Google Maps không đủ vị trí hiện tại, có thể chỉ hiện preview và cho người dùng bắt đầu chỉ đường. Không coi mở liên kết là đã giao. Không có API key/Billing cho Maps URLs. Chỉ truyền lat/lng/customer destination, không đưa PII dư thừa vào query. Không thay Google Maps thành truck navigation nếu chưa có hỗ trợ phù hợp; biển báo/quy định thực tế ưu tiên.

## 11. Đặc tả Route Optimization Engine

### 11.1 Mô hình

Một vehicle / một driver / một route, bài toán TSP khép kín (trường hợp đặc biệt của VRP), không cần phân cụm cưỡng bức hoặc phân xe trong MVP. Nhóm khu vực bằng lịch, có thể dùng cụm làm seed chứ không khóa thứ tự theo khoảng cách chim bay.

Input: Depot start/end, approved stops, vehicle profile, energy price & consumption, cost weights, provider option, constraints excluded arcs, start time nếu mode hỗ trợ. Khi replan: actual start, remaining stops, same return depot.

Matrix A có n = số stop vật lý + 1 kho cho tuyến khép kín, có cost\_{ij} thời gian theo giây và khoảng cách mét trên đường. Không đối xứng; i→j có thể khác j→i. Mỗi pair thiếu được biểu diễn unreachable/null, không dùng số 0 hoặc khoảng cách chim bay làm đường thật.

### 11.2 Chi phí đa tiêu chí đề xuất

```text
T_ij = duration_seconds / 3600
D_ij = distance_meters / 1000
E_ij = D_ij * (vehicle_consumption_per_100km / 100) * energy_price_vnd

C_ij = VT * T_ij + VD * D_ij + VE * E_ij
```

- VT: VND/giờ (giá trị thời gian), VD: VND/km (chi phí/quãng đường ngoài năng lượng hoặc penalty), VE: hệ số ưu tiên năng lượng không đơn vị.

- Đề xuất đặt VE=1, VT và VD do chủ dự án xác nhận; VD có thể 0 nếu không muốn đếm trùng năng lượng (E tỷ lệ với D khi tiêu hao cố định). Nếu chưa cấu hình, cung cấp chế độ mặc định minh bạch cân bằng chuẩn hóa T/D, ghi rõ chưa đủ dữ liệu dự báo tiền năng lượng, không ngẫu nhiên gán giá. Cho preset “Ưu tiên nhanh”, “Cân bằng”, “Ưu tiên tiết kiệm”.

- TotalCost = tổng C_ij cho tất cả chặng bao gồm quay về.

- Các constraints: tất cả stop hợp lệ đúng một lần, không đi arc unreachable, không đổi phần đã hoàn thành, bắt đầu/kết thúc đúng. Hạn chế xe là constraint/profile nếu provider có dữ liệu; nếu không phải qua kiểm tra thủ công.

- Hiển thị tổng km, thời gian chạy xe, năng lượng/chi phí dự kiến và thông số đã sử dụng, so sánh baseline nhập đơn/theo thứ tự thủ công cùng matrix. Thời gian giao tại khách không phát sinh từ matrix; nếu thêm duration giao mặc định/người dùng thì trình bày riêng, không giả làm thời gian chạy.

### 11.3 Solver MVP

Ưu tiên TypeScript native trong Supabase Edge Function (không cần cài OR-Tools native, giới hạn CPU cần benchmark). Dùng nearest neighbor hoặc cheapest insertion nhiều seed + local search (relocate, swap, 2-opt tùy xử lý matrix bất đối xứng). Với 2-opt, phải tính lại đầy đủ cost khi đảo chiều do directed graph. Dùng deterministic tie-break bằng stop ID; giới hạn CPU/candidate iterations và return best feasible. Nếu baseline khả thi, solver không được trả kết quả cost tệ hơn baseline (giữ min). Không tuyên bố tối ưu tuyệt đối. Nếu dữ liệu không đủ để có tuyến khả thi, return error/manual resolution chứ không bỏ khách.

```text
validate input -> dedupe stops có xác nhận -> estimate units/budget
matrix = provider.getMatrix(locations, profile)
validate every required leg candidate and normalize units/indices
baseline = input_order (only if feasible)
candidates = multi_start_initial_solution(matrix, depot, stops)
best = best feasible among baseline + candidates
best = bounded_local_search(best, directed_cost_matrix)
assert includes every stop exactly once; correct start/end
geometry = provider.getGeometry(best sequence in chunks)
return preview metrics + sources + warnings + version token
```

Đề xuất giới hạn solver CPU < 0,5 giây cho n=31 trên runtime thực, API wall time mục tiêu <= 30 giây với mạng ổn định, timeout/hiển thị tiến độ nếu vượt. Không giữ full matrix trong DB; chỉ giữ tạm trong request nếu license cho phép. Yêu cầu heavy solver hoặc multi-vehicle thực sự mới triển khai OR-Tools trên Python/.NET container có hạ tầng thích hợp; không chạy OR-Tools native trên Edge Functions miễn phí.

### 11.4 Matrix batching và polyline

- Google: 31×31=961 elements. Chia origins/destinations theo cap mỗi request (625 khi mode thông thường, 100 ở mode traffic-aware-optimal); chẳng hạn mỗi group <= 15/16, hoặc <=10 cho cap 100; ghép bằng originIndex/destinationIndex không dựa thứ tự trả.

- Mapbox: tối đa 25 tọa độ đầu vào cho driving, 10 cho driving-traffic ở matrix. Chia 31 điểm thành nhóm kích thước không quá 12 (ví dụ 11/10/10), gọi các block (Gi,Gj) với union <=25 và sources/destinations tương ứng; 9 block bao phủ matrix, không vượt giới hạn. Với traffic, nhóm <=5; không sử dụng mode này mặc định nếu chưa kiểm tra chi phí/coverage.

- Mapbox Directions tối đa 25 tọa độ tổng/chunk; Google Compute Routes tối đa 25 intermediate waypoints (kiểm tra billing category). Cắt thứ tự đã tối ưu thành các đoạn mà cuối đoạn trước = đầu đoạn sau; ghép đúng thứ tự không tái tối ưu từng đoạn.

- Geometry hiển thị online đúng provider và attribution; nếu không lấy được geometry, giữ list và markers, chỉ vẽ đường nối minh họa có nhãn (không ghi là đường giao thông thực tế).

- Một route dùng một matrix provider, một profile nhất quán và phiên bản data. Không pha thời gian của A với geometry của B nếu điều khoản hoặc tính nhất quán không cho phép.

### 11.5 Phương tiện/đường miền núi

Xe tải như K250 và các ô tô khác có thể khác giới hạn tải trọng, kích thước, cầu/đường cấm. Mapbox driving matrix và Google Maps URL driving thông thường không phải cam kết truck routing chính xác. Khi xe chọn là tải:

1. Ghi dimensions/weight/profile thật; hiển thị cảnh báo “chưa xác minh đường xe tải” nếu provider thiếu dữ liệu.

2. Kho/driver kiểm tra tuyến và đường cấm bằng nguồn phù hợp và kinh nghiệm địa phương; cho ghi đoạn/điểm cần tránh, địa điểm giao thay thế đã xác nhận.

3. Không đánh dấu “tuyến an toàn cho xe tải” nếu chưa có provider/profile đã kiểm chứng. Nếu cần bảo đảm mức tự động, đánh giá truck-specific routing (ví dụ ORS tự host profile driving-hgv, provider thương mại truck hoặc Google large vehicle routing nếu khả dụng và điều kiện phù hợp). Không mặc định tính năng/coverage Việt Nam.

4. Pilot tuyến thật ở cả khu phố, đường hẹp/nông thôn và miền núi; so sánh số km, thời gian và lỗi tiếp cận. Chỉ bật production tự động sau nghiệm thu.

## 12. Kiến trúc kỹ thuật đề xuất (Cloud-first chi phí thấp)

### 12.1 Quyết định stack

| Layer | Đề xuất MVP | Lý do |
| - | - | - |
| Frontend | React + TypeScript + Vite, React Router, TanStack Query (tùy) | SPA nhẹ, responsive |
| PWA | Service Worker / vite-plugin-pwa, IndexedDB (Dexie hoặc tương đương) | Offline tuyến và outbox |
| Form/validation | Zod hoặc tương đương | Shared schema, kiểm tra API/import |
| Backend | Supabase Edge Functions (Deno/TS), PostgreSQL RPC/transactions | Không vận hành backend server riêng; nghiệp vụ xác thực và server-only secrets |
| DB/Auth | Supabase PostgreSQL + Auth + RLS | Quota free phù hợp thử nghiệm nhỏ; dữ liệu quan hệ |
| Maps (mặc định đề xuất) | Mapbox GL JS + Mapbox Matrix/Directions | Hạn mức miễn phí lớn hơn cho matrix; online web bản đồ đồng bộ |
| Provider phụ | Google Maps JS + Google Routes API | Adapter tùy cấu hình, có thể trả phí; không trộn Google Routes data lên non-Google map |
| Solver | TypeScript heuristic | Chạy 20–30 điểm, không binary native |
| Navigation | Google Maps URL | Không mất phí API cho liên kết, sử dụng app Maps sẵn có |
| Hosting | Cloudflare Pages (SPA static), HTTPS | Free tier để pilot, tránh Vercel Hobby thương mại |
| CI/CD | Git repo private + GitHub Actions/Cloudflare deploy + Supabase CLI migrations | Reproducible, test trước release |
| Observability | safe structured logs, quota counters, audit | Không log token/PII, kiểm tra chi phí |

**Không bắt buộc dùng ASP.NET Core ở MVP:** đây là thay đổi đề xuất có chủ đích so với thiết kế initial. Khi đội dev đã có nền tảng .NET và cần OR-Tools native, có thể dùng .NET Web API/container trên Render paid hoặc VPS, giữ frontend và data contract. Render Free chỉ test.

```mermaid
flowchart TD
  A[Cloudflare Pages - React PWA] --> B[Supabase Auth]
  A --> C[Supabase Edge Functions]
  A --> D[Supabase PostgREST read via RLS]
  C --> E[PostgreSQL - transactions and RLS]
  D --> E
  C --> F[Routing adapter + TS solver]
  F --> G[Mapbox Matrix/Directions]
  F --> H[Google Routes adapter]
  A --> I[Provider matching web map]
  A --> J[Google Maps URL]
  A <--> K[IndexedDB - route snapshot and outbox]
```

DB nghiệp vụ và auth ở Supabase, frontend static không chạy solver server ở Cloudflare Pages. Không đưa secret vào VITE\_\*; public map token riêng, giới hạn scope/domain; routing key riêng ở server. Các thao tác thay đổi nhạy cảm (phát hành, gán xe, đổi tuyến, cập nhật event, quota, import commit) qua Edge Function + transactional SQL kiểm tra quyền/lock; đọc có thể qua RLS. Hạn chế bypass service role (nếu cần dùng, chỉ server, kiểm tra actor/org). Các provider trong giao diện Admin chỉ bật sau khi có key và phê duyệt.

### 12.2 Cấu trúc repo gợi ý

```text
drms/
  apps/web/src/{features,components,routes,lib,pwa}/
  packages/domain/{schemas,types,optimizer,provider-contracts}/
  supabase/functions/{orders-import,qr-resolve,routes-optimize,routes-publish,
                      routes-replan,delivery-events-sync,admin-settings}/
  supabase/migrations/
  supabase/tests/
  tests/{unit,integration,e2e,fixtures}/
  docs/{requirements,runbook,provider-evaluation}/
  .env.example
  README.md
```

Không tạo tài khoản/khóa thanh toán trong mã; môi trường dev, staging/pilot và production tách; test dùng fixture giả lập.

## 13. API contracts (logical endpoints)

Có thể map tới Supabase RPC / Edge Function / REST phù hợp; không bắt buộc dựng web server riêng. Tất cả endpoint ngoại trừ login yêu cầu auth, org/role check, validation. UTC timestamp ISO 8601. Mọi write quan trọng có idempotency key hoặc event_id/version.

| Method | Logical endpoint | Request/Response |
| - | - | - |
| POST | /auth/login | Auth token qua Supabase |
| GET/POST/PATCH | /customers, /customers/\:id | List/filter/create/update |
| POST/PATCH | /customers/\:id/locations | Tọa độ, nguồn, xác minh |
| GET/POST/PATCH | /orders, /orders/\:id | CRUD giới hạn theo trạng thái |
| POST | /orders/parse-qr | raw_url → candidates, confidence, reason, needs_confirmation |
| POST | /orders/import/preview | parsed rows → errors, duplicates, import_token |
| POST | /orders/import/commit | token + approved rows + idempotency key |
| GET/POST/PATCH | /settings/{warehouses,vehicles,regions,schedules,users} | RBAC |
| POST | /routes | selected order IDs, date/region/warehouse/vehicle/driver |
| POST | /routes/\:id/estimate | n, strategy, projected API units/cost + config |
| POST | /routes/\:id/optimize | version, objective config → preview/metrics/warnings |
| PATCH | /routes/\:id/reorder | expectedVersion, remaining stable_stop_ids |
| POST | /routes/\:id/publish | expectedVersion, accepted preview |
| GET | /routes/\:id | current version, stops, outcomes, source, flags |
| GET | /driver/routes/today | assigned routes only |
| GET | /routes/\:id/next-stop | next pending stable stop, orders |
| POST | /routes/\:id/start | start event |
| POST | /routes/\:id/reoptimize | start coordinate/source, remaining version → preview |
| POST | /delivery/events/sync | events[]; per-event ACK / duplicate / conflict / failed |
| POST | /routes/\:id/complete | return to warehouse confirmation & event |
| GET | /reports/delivery | planned_date/route_id/driver_id, counts |
| GET/PATCH | /settings/providers | status/config, cap; no key in response |

Example optimize request:

```json
{
  "routeId": "00000000-0000-4000-8000-000000000001",
  "expectedVersion": 1,
  "provider": "MAPBOX",
  "profile": "driving",
  "objective": "BALANCED",
  "idempotencyKey": "demo-optimize-001"
}
```

Example delivery event (dữ liệu minh họa):

```json
{
  "eventId": "00000000-0000-4000-8000-000000000002",
  "routeId": "00000000-0000-4000-8000-000000000001",
  "routeVersion": 2,
  "orderId": "00000000-0000-4000-8000-000000000003",
  "stableStopId": "00000000-0000-4000-8000-000000000004",
  "attemptId": "00000000-0000-4000-8000-000000000005",
  "type": "DELIVERED",
  "deviceTime": "2027-01-05T03:20:00Z",
  "gps": {"status": "DENIED"}
}
```

Actor lấy từ JWT, không tin actor_id client. API trả error code: INVALID_COORDINATE, QR_UNRESOLVED, DUPLICATE_ORDER, FORBIDDEN, VERSION_CONFLICT, ROUTE_UNREACHABLE, PROVIDER_QUOTA, PROVIDER_UNAVAILABLE, AUTH_REQUIRED, INVALID_TRANSITION. HTTP 400/422, 401, 403, 409, 429, 503 tương ứng; không trả internal stack. Batch sync trả kết quả từng event; transaction giữ đúng state và sequence. Provider 429/403/400 không retry vô hạn, 5xx/timeouts retry giới hạn có budget.

## 14. Offline-first và đồng bộ

Phải test trên iPhone Safari/PWA và Android Chrome, desktop Chrome/Edge (phiên bản đang sử dụng). PWA không bảo đảm hoạt động nền khi app đóng, nên foreground sync là bắt buộc.

1. Online tại kho: đăng nhập, tải app shell và route snapshot gồm mã/tên/sđt, tọa độ doanh nghiệp đã xác minh, thứ tự, trạng thái, version. Chỉ tải phần cần giao. Không cache token vào service worker hay cache API dữ liệu riêng tư tùy tiện.

2. IndexedDB keys phân tách org/user/route; lưu snapshot và outbox; hiển thị số đơn local pending, last synced, route version.

3. Sau khi thao tác offline, ghi event + cập nhật projection trong một transaction IndexedDB trước khi báo “đã lưu trên máy”. Không đánh dấu là server đã nhận.

4. Khi app mở/visibility trở lại, online event, nút đồng bộ: ping endpoint/auth, gửi event theo thứ tự; backend kiểm quyền hiện tại, event_id duy nhất, order/attempt, state transition. Kết quả duplicate được ACK như success nhưng không ghi lại.

5. Conflict (đơn đổi người giao, đã giao từ thiết bị khác, trạng thái không phù hợp): giữ event trong hàng đợi/đánh dấu cần xử lý; quản trị viên đối soát và lưu correction; không overwrite giao thành công.

6. Hàng đợi còn dữ liệu thì cảnh báo trước đăng xuất/xóa local; không chuyển dữ liệu sang account khác. Nếu hết session offline, cho tiếp tục ghi sự kiện cục bộ với snapshot đã tải trong ca và yêu cầu đăng nhập lại trước đồng bộ; không fetch/cho mở dữ liệu của tài khoản khác.

7. Sau ACK và hoàn thành tuyến, xóa dữ liệu nhạy cảm local theo chính sách thời gian lưu đề xuất (trong vòng 24h từ khi tuyến hoàn tất đồng bộ; configurable). Không xóa event chưa ACK. Thiết bị mất hoặc browser tự dọn storage có thể mất dữ liệu cục bộ; khuyến nghị kiểm tra readiness, sao lưu giấy và thiết bị khóa màn hình.

8. Google Maps dẫn đường khi mất mạng tùy bản đồ tải offline và khả năng ứng dụng; người dùng chuẩn bị Google offline map hợp lệ trước ca nếu cần. PWA chỉ cam kết danh sách/coordinate/event, không bao gồm offline map tiles/provider geometry nếu chưa có quyền, không tối ưu mạng đường offline.

## 15. Non-functional Requirements (NFR)

Các mục tiêu định lượng dưới đây là đề xuất nghiệm thu/pilot, không phải SLA nhà cung cấp.

| ID | Yêu cầu |
| - | - |
| NFR-01 | Giao diện responsive, hoạt động với iPhone Safari, Android Chrome, desktop Chrome/Edge; xác nhận thao tác < 3 bước từ màn hình driver. |
| NFR-02 | Luồng QR có fallback camera/ảnh/URL/tọa độ; 30 đơn không mất khi review; import 1000 dòng đề xuất xử lý preview hợp lý, có progress và giới hạn. |
| NFR-03 | Khi mạng ổn định, list/next-stop mục tiêu dưới 2s p95 cho dữ liệu thử; optimize 31 points mục tiêu <=30s wall với timeout rõ; solver <=0.5s CPU benchmark; không freeze UI. |
| NFR-04 | HTTPS, auth từng user, RLS deny by default, role/ownership check, rate limiting, email reset, MFA admin SHOULD, secret server-only, CSP/XSS/CSRF controls phù hợp, import và redirect validation, dependency updates. |
| NFR-05 | Data minimization: chỉ hồ sơ khách/thông tin vị trí cần giao, GPS chỉ lúc xác nhận và nếu được cấp quyền; không liên tục tracking; provider không nhận tên/sđt; không ghi raw PII/token trong logs. |
| NFR-06 | Personal data protection: xác định mục đích, thông báo, cơ sở xử lý, thời hạn lưu, quyền truy cập/sửa/xóa phù hợp; duyệt điều khoản xử lý/chuyển dữ liệu ra nước ngoài với doanh nghiệp trước go-live. Chính sách provider/công ty phải cho phép gửi tọa độ khách ngay cả khi đã bỏ tên/sđt. Không khẳng định tọa độ là dữ liệu vô danh. |
| NFR-07 | Bảo toàn dữ liệu: database constraint/transactions để tránh trùng đơn hoặc event; backup mã hóa ngoài dự án (đề xuất hằng ngày) và restore test trước production; RPO đề xuất 24h, RTO 1 ngày làm việc do chủ dự án duyệt. |
| NFR-08 | Mọi báo cáo/tuyến có trạng thái đồng bộ; UI phân biệt km/thời gian/chi phí dự kiến và thực tế. Không tuyên bố tối ưu tuyệt đối hoặc truck-safe khi thiếu chứng cứ. |
| NFR-09 | Provider timeout/quota được xử lý; list offline không phụ thuộc tile API. Free hosting không có cam kết uptime; có quy trình fallback giấy/tọa độ và phương án nâng cấp. |
| NFR-10 | Maintainability: TS strict, domain logic pure có unit tests; migrations SQL trong repo, secrets riêng, provider interface/cost meter; không hardcode vùng/xe/nhân viên. |
| NFR-11 | Accessibility: contrast đủ, button lớn, không chỉ dùng màu cho trạng thái; drag reorder có nút tương đương; keyboard cho desktop; không thao tác khi lái xe. |
| NFR-12 | Khả năng mở rộng: DB bổ sung nhiều route/driver/vehicle, chỉ tải dữ liệu cần; khóa concurrent operations. Không có yêu cầu multi-vehicle solver trong MVP. |

## 16. Chi phí cloud và bản đồ (tham chiếu công khai 01/01/2027)

### 16.1 Hosting / database

| Dịch vụ | Hạn mức/điều kiện tham khảo | Quyết định |
| - | - | - |
| Cloudflare Pages | Static assets miễn phí; Pages Functions/Workers Free cùng quota 100.000 request/ngày; CPU Workers Free 10ms/request | Frontend static; không chạy solver nặng trên Workers Free |
| Supabase Free | 500 MB database, 50.000 MAU, 1 GB storage, 5 GB egress (ngoài cached egress riêng), 500.000 Edge invocations/tháng; free projects có thể pause sau 1 tuần không sử dụng | Pilot; kiểm tra quota, commercial/DPA, sao lưu ngoài dự án; không coi như SLA production |
| Supabase Edge limits | 256 MB memory, CPU 2s/worker, free wall time 150s | TS solver giới hạn CPU, benchmark; chia batch nếu cần |
| Supabase Pro | Từ 25 USD/tháng theo pricing; có backup tự động, quota cao hơn | Nâng cấp khi dữ liệu thật/uptime quan trọng hoặc free không đủ |
| Vercel Hobby | Chỉ cá nhân/phi thương mại theo điều khoản | Không dùng vận hành doanh nghiệp; Vercel Pro là lựa chọn trả phí khi cần |
| Render Free | Web service ngủ sau 15 phút idle, khởi động lại khoảng một phút; DB free hết hạn sau 30 ngày, filesystem web service ephemeral; nhà cung cấp không khuyến nghị production | Test cho backend native, không lưu dữ liệu vận hành dài hạn |

Đề xuất dùng Cloudflare Pages + Supabase Free để xây và pilot, tài khoản cloud đứng tên doanh nghiệp, dev được cấp quyền. Khi chạy thật, cân nhắc Supabase Pro cho backup/khả dụng. Nếu có yêu cầu dữ liệu không lưu/xử lý ở khu vực cloud hiện tại, phải chọn host phù hợp. Tên miền riêng, backup storage, compute riêng, SMS/email nâng cao, băng thông/API vượt quota có thể phát sinh phí; chưa gồm thuế, tỷ giá hay chi phí công dev. Không yêu cầu mua domain để thử.

### 16.2 Chi phí ở đâu?

| Thành phần | Có tính phí không? | Đề xuất |
| - | - | - |
| Quét QR/parse URL có tọa độ tường minh | Không gọi API bản đồ | Local decoder/validation |
| Google Maps URL để mở dẫn đường từng điểm | Không phát sinh Maps Platform API fee, không cần key | Luôn dùng cho từng khách |
| Mapbox GL JS online | 50.000 map loads/tháng free theo pricing public, sau đó từ 5 USD/1000 ở tier đầu | Khởi tạo map một lần/trang, cập nhật marker không remount |
| Mapbox Matrix API | 100.000 elements/tháng free, tier tiếp theo 2 USD/1000 | Đề xuất ứng viên mặc định nếu kiểm thử/điều khoản đạt |
| Mapbox Directions API | 100.000 requests/tháng free, tier tiếp theo 2 USD/1000 | Lấy geometry theo chunk đã tối ưu |
| Google Maps JavaScript Dynamic Maps | Essentials free cap 10.000 events/tháng; billing/key cho production | Chỉ bật khi chọn Google map |
| Google Routes Matrix Essentials | 10.000 elements/tháng free, 5 USD/1000 ở tier đầu | Chỉ bật khi có billing/quota và budget |
| Google Routes Matrix Pro | 5.000 elements/tháng free, 10 USD/1000 ở tier đầu | Tránh tính năng nâng SKU không cần thiết |
| Google Routes Compute Routes | Tính theo request, SKU phụ thuộc tính năng | Ước tính riêng cho geometry |
| Geocoding/Places | Tính phí/caps tùy SKU | Không gọi thường xuyên vì QR đã có tọa độ; chỉ tùy chọn khi cần xác minh và được phép |
| OSM engine tự host | Mã nguồn/dữ liệu có giấy phép tương ứng, không đồng nghĩa cloud miễn phí | Phương án nếu kiểm chứng tài nguyên máy chủ/dữ liệu, nhân sự bảo trì |
| ORS hosted | Có Standard Plan hạn mức; điều khoản về gửi dữ liệu cá nhân và giấy phép/attribution cần xem xét | Chỉ dùng sau phê duyệt bằng chứng phù hợp, không coi là fallback mặc định |

### 16.3 Dự toán matrix thực tế

Giả định 26 ngày giao/tháng, mỗi đơn một vị trí riêng, một lần optimize/ngày, cả kho, lấy full square matrix (kể cả đường chéo để dự toán bảo thủ), không tính retry hay replan. Pricing global public của Google/Mapbox (không gồm thuế/tỷ giá, các SKU khác).

| Điểm giao/ngày | N gồm kho | Elements/ngày N² | Elements/tháng | Google Essentials matrix vượt cap | Mapbox matrix nếu còn đủ free quota |
| -: | -: | -: | -: | -: | -: |
| 20 | 21 | 441 | 11.466 | \~7,33 USD | 0 USD |
| 25 | 26 | 676 | 17.576 | \~37,88 USD | 0 USD |
| 30 | 31 | 961 | 24.986 | \~74,93 USD | 0 USD |

Google Pro cùng 30 điểm: (24.986 − 5.000) × 10/1000 = \~199,86 USD/tháng riêng matrix nếu toàn bộ request tính SKU này. Không suy luận mọi request đều Pro, kiểm tra mode/field/feature và hóa đơn thật.

Với 30 điểm × 26 ngày × 3 lượt full matrix mỗi ngày = 74.958 elements/tháng, vẫn dưới cap Mapbox 100.000 nếu không chia sẻ quota với app khác; nhưng replan nên dùng chỉ các điểm chưa giao và không nhất thiết tính full. 4 lượt/ngày = 99.944, gần sát trần, chưa kể retry/route test. Không coi bảng là bảo đảm chi phí 0. Payload batching không thay đổi số elements nếu lấy đủ cùng N².

Mapbox là ứng viên mặc định cho giá, **Google Maps App vẫn dùng để dẫn đường từng điểm**, không cần Google Routes API cho việc mở app. Mapbox không bảo đảm đường tốt hơn Google tại Hòa Bình; cần benchmark trực tiếp. Google có thể là lựa chọn thay thế nếu chất lượng tốt hơn và ngân sách được duyệt.

### 16.4 Kiểm soát chi phí và data licensing

- Tenant Admin đặt monthly cap ban đầu và paid_allowed=false (đề xuất); quota app phải tính cả inflight reservation và đã dùng, ngăn double click, release/đối soát request lỗi thận trọng. Soft alert đề xuất 50/80/95% cap, hard stop tại cap. Cấu hình quota/key restrictions từ provider console khi hỗ trợ.

- Budget alert cloud không tự dừng hóa đơn. Tính usage thực tế từ billing/dashboard, kiểm soát gọi API ở backend. Public map token bị giới hạn origin/scope nhưng map loads ở client chỉ có thể kiểm soát tương đối; kiểm tra hóa đơn.

- Không polling matrix hoặc tự gọi reoptimize mỗi giao xong, mỗi lần kéo-thả hay tải trang. Một lượt lập tuyến + chỉ replan khi thay đổi đủ lớn/được xác nhận.

- Separate map renderer: Mapbox route data trên Mapbox map theo license; Google Routes output không hiển thị trên non-Google map theo điều khoản Google; không proxy/scrape Google Maps để lấy matrix hoặc tiles miễn phí. Không lưu API matrix, geometry hoặc metrics vượt quyền lưu. Route IDs, danh sách/sequence nghiệp vụ và tọa độ do doanh nghiệp cung cấp/xác minh lưu theo cơ sở quyền hợp lệ; nếu kết quả sequence/metrics là dữ liệu phát sinh từ provider, rà soát quyền lưu/order use/offline trước go-live; nếu không cho phép chọn provider khác/self-host và chỉ lưu trình tự nghiệp vụ hợp lệ, không dùng hạn chế cache làm lý do vi phạm yêu cầu offline.

- OSM tiles công cộng không phải dịch vụ production SLA và không được bulk-download/offline; cần provider tiles có quyền phù hợp hoặc tự host.

- ORS hosted hiện chuyển endpoint sang api.heigit.org; không dùng địa chỉ cũ. Chỉ đánh giá nếu điều khoản chuyển dữ liệu vị trí và giấy phép phù hợp. Nếu cần tránh gửi địa điểm khách ra ngoài, đánh giá self-hosted ORS/OSRM/Valhalla với OSM, license attribution, cập nhật dữ liệu và tài nguyên; không dùng demo public cho vận hành.

- Mapbox API keys/Google billing chỉ được cấp sau khi owner đồng ý điều khoản. Tọa độ khách có thể là dữ liệu cá nhân dù không kèm tên; thử nghiệm bằng dữ liệu tổng hợp trước. Kiểm tra DPA/region/chuyển dữ liệu, quyền lưu sequence, polyline, attribution, mục đích xử lý, retention theo provider trước khi bật live.

## 17. Acceptance Criteria và Test plan

Mỗi case gồm Given/When/Then. Dữ liệu mẫu nhân tạo, không dùng PII thật trong log/test. QA phải chạy trên 2 nền tảng di động, tối thiểu một bộ 30 đơn phân bố hỗn hợp.

| AC | Given / When / Then | FR liên quan |
| - | - | - |
| AC-01 | Given driver A đăng nhập, khi GET route driver B hoặc gọi publish/admin API, then 403/không có dữ liệu; admin, kho đúng quyền hoạt động. | 001–002 |
| AC-02 | Given kho đã lưu khách và vị trí, khi tìm theo mã/sđt và tạo đơn mới, then tái sử dụng pin đúng; sửa hồ sơ không đổi snapshot lịch sử. | 006–009 |
| AC-03 | Given QR URL có lat/lng thật, khi scan, then parser nhận tọa độ đúng, tên/sđt/mã đơn vẫn phải đối chiếu; QR link rút gọn/lỗi/âm độ/tâm map không tự phát hành. | 010–012 |
| AC-04 | Given file 30 dòng có trùng và lỗi, khi preview & commit, then liệt kê từng lỗi, chỉ lưu dòng được duyệt, import lại không nhân đôi, sđt giữ 0 đầu. | 013–015 |
| AC-05 | Given 30 đơn hợp lệ, kho và xe/lái xe được chọn, when optimize, then đủ đơn/stop, bắt đầu và kết thúc kho, matrix có hướng đủ các block, tổng cost không vượt baseline khả thi; thống kê cảnh báo xe tải. | 003–005,016–020 |
| AC-06 | Given 30 điểm có geometry online, khi xem web, then toàn bộ markers được đánh số đúng, đường theo sequence và phù hợp provider; geometry thiếu hiển thị fallback list + nhãn. | 021,038 |
| AC-07 | Given 10 điểm đã giao, khi kéo thả/reoptimize, then chỉ cập nhật 20 điểm còn lại, giữ lịch sử/version, không đổi kho đích; version stale không ghi đè. | 022–025 |
| AC-08 | Given iPhone/Android có/không có Google Maps, khi nhấn nút điều hướng, then mở app/browser với đích lat/lng đúng; chỉ một điểm, có copy fallback, không tự xác nhận đã giao. | 026–027 |
| AC-09 | Given khách đã giao, khi xác nhận GPS được cấp quyền/từ chối/timeout, then có đúng một event và timestamp, trường GPS/accuracy hoặc lý do; vẫn giao được nếu không cấp quyền. | 028–029 |
| AC-10 | Given giao thất bại, khi chọn skip/retry/end/reschedule (thử từng trường hợp), then không tính delivered, retry giữ order ID, hẹn có ngày, history còn, báo cáo đúng. | 030–032 |
| AC-11 | Given tuyến đã tải online, when bật airplane mode, đóng/mở lại web, xác nhận 3 đơn, then list + event pending còn; khi mạng về mở web, server nhận đủ đúng một lần dù retry 2 lần. | 033–035 |
| AC-12 | Given event offline cũ và tuyến đã đổi người giao/version, when sync, then ACK nếu còn hợp lệ hoặc conflict nếu không; không làm mất event và không ghi đè dữ liệu đã giao. | 024,035 |
| AC-13 | Given 25 đơn (20 delivered, 2 skip, 1 retry, 2 reschedule), when report, then đã giao 20, chưa giao 5, tổng 25; làm thử nhiều đơn tại 1 stop và giao lại. | 036–037 |
| AC-14 | Given provider A quota hit hoặc unavailable, when optimize, then cảnh báo và không tự bị charge provider B; khi admin duyệt và cấu hình B, route mới dùng đúng B + renderer, dữ liệu source nhất quán. | 018,038–040 |
| AC-15 | Given đơn/xe/driver đã active ở một route, when tạo assignment trùng song song, then DB transaction ngăn trùng và trả lỗi rõ. | 025 |
| AC-16 | Given browser offline lưu tài khoản A, when account B đăng nhập hoặc A logout, then không đọc dữ liệu A; cảnh báo outbox chưa ACK và xử lý an toàn. | 002,033–035 |
| AC-17 | Given cloud/project free được restore từ backup test, then dữ liệu, membership, RLS, lịch sử và secrets cấu hình lại đúng; không đưa token vào JS bundle/logs. | NFR-04,07 |
| AC-18 | Given fixture directed matrix có unreachable/null, when optimize, then solver không đi cạnh bất khả thi, không âm thầm bỏ stop; route fail hoặc preview cần xác minh. | 018–020 |
| AC-19 | Given QR redirect đến domain lạ/private network và file chứa công thức nguy hiểm, when import/resolve, then từ chối/neutralize an toàn, không fetch mạng nội bộ, không execute nội dung. | 010–013, NFR-04 |
| AC-20 | Given route 30 điểm và 2 nhóm xe tại vùng pilot, when so sánh các provider với tuyến đi thực tế, then ghi sai lệch và lỗi tiếp cận, owner duyệt profile trước go-live, không gán nhãn an toàn tuyệt đối. | 005,019–021,040 |

Unit tests: parser URLs và redirect allowlist; input ranges/phone; cost function và solver asymmetric/closed tour/no duplicate; matrix batches đúng đủ pair; grouping multi-order; transitions; sync IDs và report dedupe. Integration: RLS across roles, transaction race + assignment, provider mock/timeout/429, event retry & conflict, quota reservations. E2E: scan/import → optimize → publish → driver offline → sync → report; iOS/Android thiết bị thật. Nonfunctional: benchmark CPU/wall, network throttling, storage recovery, restore, security review.

**Chỉ tiêu pilot đề xuất:** 5–10 tuyến thực tế đại diện thành phố, cụm gần và điểm xa/mountain; ghi route thời gian/km dự kiến và quãng đường/thời gian thực nếu có log hợp lệ; so sánh cùng bộ đơn với baseline. Chưa đặt tỷ lệ tiết kiệm khi chưa đo; mục tiêu solver bằng hoặc tốt hơn baseline cùng matrix và giảm thao tác nhập/quét.

## 18. Traceability, backlog và Definition of Done

### 18.1 Requirements traceability

| UR | FR chính | AC |
| - | - | - |
| UR-01 | FR-001–002 | AC-01,16,17 |
| UR-02 | FR-006–009,040 | AC-02,03 |
| UR-03 | FR-009–015,017 | AC-03,04,19 |
| UR-04 | FR-003–005,014,016,024–025,032 | AC-05,07,15 |
| UR-05 | FR-005,017–020 | AC-05,18,20 |
| UR-06 | FR-021,026–027 | AC-06,08 |
| UR-07 | FR-022–025 | AC-07,12 |
| UR-08 | FR-028–029 | AC-09 |
| UR-09 | FR-030–032 | AC-10,13 |
| UR-10 | FR-033–035,040 | AC-11,12,16 |
| UR-11 | FR-032,036–037 | AC-13 |
| UR-12 | FR-018,038–040 | AC-14,17,20 |
| UR-13 | FR-002–005,016,024–025 | AC-01,15 |
| UR-14 | FR-013,015 | AC-04 |

### 18.2 Development roadmap (đề xuất 4–6 tuần, không cam kết tiến độ)

| Milestone | Work item | Deliverable / Gate |
| - | - | - |
| M0 Spike & xác nhận | QR thật, tọa độ kho, mẫu Excel, vehicle profile, provider legal/quality + quote, data/privacy | Parser thử, matrix/geometry 31 điểm, quyết định provider; không dữ liệu khách thật tới API chưa duyệt |
| M1 Foundation | Auth, RBAC/RLS, schema, khách/kho/xe/lịch, UI desktop/mobile | CRUD + migrations + security tests |
| M2 Intake | QR camera/ảnh, URL, import preview/commit, chống trùng | 30 đơn hợp lệ từ dữ liệu fixture, lỗi xử lý rõ |
| M3 Route | Provider adapters (Mapbox + Google), solver, map, budget guards, publish/version | 30 điểm đúng, compare baseline, quota/provider switch |
| M4 Delivery + offline | PWA, driver app web, navigation, outbox, sync conflict, status & return | E2E iOS/Android + offline test |
| M5 UAT & rollout | Báo cáo, pilot thực tế, backup/restore/security, runbook, training | Product Owner nghiệm thu AC, duyệt ngân sách/provider/GPS/privacy |

### 18.3 Definition of Done

- Code repo private, README setup test/deploy, .env.example chỉ tên biến, không key thật. Cloud ownership/billing doanh nghiệp.

- DB migrations/RLS, unit/integration/e2e tests và test report, fixture 30 điểm, tài liệu API và data dictionary cập nhật.

- UAT pass tất cả MUST; có danh sách lỗi tồn đọng và owner phê duyệt SHOULD/LATER.

- Bàn giao README người kho/admin/driver, video hoặc hướng dẫn thao tác ngắn, QR mẫu anonymized, import template, backup/restore runbook, ngân sách/quota settings.

- Không coi SRS này là ứng dụng đã triển khai; chưa có kết quả thử tuyến thật hay đo tiết kiệm.

## 19. Các quyết định cần xác minh trước triển khai production

Không cần chặn developer khởi tạo/test với dữ liệu mẫu, nhưng là gate trước khi sử dụng dữ liệu/xe thật:

| ID | Cần xác nhận | Đề xuất mặc định / ảnh hưởng |
| - | - | - |
| OPEN-01 | Địa chỉ và tọa độ kho thật, quy tắc lịch vùng/ngày (gồm ngoại lệ) | Admin nhập cấu hình, không hardcode tên địa danh hoặc lịch cũ |
| OPEN-02 | 5–10 QR mẫu đã che PII của phiếu xuất, URL đầy đủ/rút gọn, có tọa độ chính xác hay place ID; nguồn tọa độ và quyền tái sử dụng | Chỉ parse URL rõ; xác minh pin thủ công nếu khó; chọn parser sau spike |
| OPEN-03 | Mẫu Excel/CSV KiotViet export, mã phiếu và mã khách thực, cơ chế khách trùng | Template đề xuất; chưa tích hợp API, không dùng mật khẩu tài khoản cho dev/test |
| OPEN-04 | Danh sách xe (loại, biển số, nhiên liệu/điện, trọng lượng/kích thước), tiêu hao, giá năng lượng, mục tiêu VT/VD/VE, thời gian làm việc, giới hạn đường | Xe K250/VF6 là ví dụ khả năng sử dụng, không tự chọn xe hay thông số; benchmark truck |
| OPEN-05 | Kho/driver ai có quyền reoptimize, có người kiêm nhiệm, phê duyệt tuyến ngoài lịch | Default kho phát hành, driver sửa phần chưa giao có quota, Admin có quyền tắt |
| OPEN-06 | Provider được phép dùng, chất lượng routing Hòa Bình/Phú Thọ, giá/điều khoản/billing cap, quyền lưu data/sequence/geometry và DPA | Mapbox là ứng viên chi phí, Google là adapter phụ; chưa bật key thật; self-host nếu cần |
| OPEN-07 | Chính sách lưu trữ PII/GPS, quyền offline, chuyển dữ liệu cloud ra nước ngoài, bảo vệ thiết bị, backup RPO/RTO | Đề xuất xóa offline sau sync & hoàn tất, không tracking; owner phê duyệt retention và compliance |
| OPEN-08 | Chỉ tiêu giảm quãng đường/thời gian cụ thể, ngân sách trả phí và mức uptime | Đo pilot rồi chốt KPI; không hứa 0 đồng lâu dài |

## 20. Tài liệu chính thức tham khảo

Các hạn mức/giá là dữ liệu công khai được đối chiếu ngày 01/01/2027; có thể thay đổi. Dev phải mở lại pricing/terms theo quốc gia tài khoản và tính năng trước khi đăng ký key/billing hoặc triển khai dữ liệu thật.

- [Google Maps URLs – hướng dẫn và điều kiện không cần key, không phí Platform](https://developers.google.com/maps/documentation/urls/get-started)

- [Google Routes API – usage and billing, matrix limits](https://developers.google.com/maps/documentation/routes/usage-and-billing)

- [Google Maps Platform – bảng giá toàn cầu](https://developers.google.com/maps/billing-and-pricing/pricing)

- [Google Maps Platform – nhóm SKU và free caps](https://developers.google.com/maps/billing-and-pricing/pricing-categories)

- [Google Routes API – data policies](https://developers.google.com/maps/documentation/routes/policies)

- [Google Maps Service Specific Terms – caching, dùng với non-Google maps, large vehicles](https://cloud.google.com/maps-platform/terms/maps-service-terms)

- [Google OR-Tools Routing](https://developers.google.com/optimization/routing)

- [Mapbox Pricing – Maps, Matrix and Directions](https://www.mapbox.com/pricing)

- [Mapbox Matrix API – giới hạn tọa độ, elements](https://docs.mapbox.com/api/navigation/matrix/)

- [Mapbox Directions API – giới hạn waypoint](https://docs.mapbox.com/api/navigation/directions/)

- [Mapbox security and tokens](https://docs.mapbox.com/help/dive-deeper/how-to-use-mapbox-securely/)

- [Mapbox Data Privacy & Security FAQ](https://www.mapbox.com/legal/legal-faq)

- [Mapbox DPA / pháp lý](https://www.mapbox.com/legal/dpa)

- [Cloudflare Pages Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/)

- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/)

- [Supabase Pricing](https://supabase.com/pricing)

- [Supabase Edge Functions limits](https://supabase.com/docs/guides/functions/limits)

- [Supabase Edge Functions pricing](https://supabase.com/docs/guides/functions/pricing)

- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)

- [Supabase Database Backups](https://supabase.com/docs/guides/platform/backups)

- [Vercel Terms of Service – Hobby](https://vercel.com/legal/terms)

- [Render Free limitations](https://render.com/docs/free)

- [OpenStreetMap Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/)

- [HeiGIT/ORS API endpoint migration](https://ask.openrouteservice.org/t/deprecating-api-openrouteservice-org-in-favour-of-api-heigit-org/7912)

- [ORS Standard commercial use & data conditions discussion](https://ask.openrouteservice.org/t/free-plan-in-an-app-with-a-paid-tier-license-cc-by-sa-4-0-personal-data-and-attribution-questions/8079) — đối chiếu với điều khoản hiện hành, không coi thảo luận là phép chuyển PII.

- [MDN Background Synchronization API – giới hạn tương thích](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API)

---

**Kết luận bàn giao:** MVP nên là Web/PWA tập trung vào dữ liệu khách hàng, chuẩn bị đơn tại kho, tối ưu tuyến và theo dõi giao. Không xây hệ thống bán hàng mới, không thu tiền, không tự xây navigation. Dùng cloud miễn phí cho pilot với guardrails; lựa chọn provider theo kết quả thực tế và quyền riêng tư. Mở Google Maps từng điểm không tốn phí API, còn tính toán tuyến toàn bộ và hiển thị bản đồ web là hai nhóm dịch vụ riêng cần quota.
