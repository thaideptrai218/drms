interface DemoShop {
  name: string;
  address: string;
  region: string;
  /** Left out for a shop nobody has been to yet. */
  at?: [lat: number, lng: number];
  note?: string;
}

/** Invented shops around Hòa Bình, with the long names and missing details that real files have. */
export const DEMO_SHOPS: DemoShop[] = [
  { name: 'Tạp hóa Hằng Nga', address: 'Khu 3, thị trấn Cao Phong', region: 'Cao Phong', at: [20.7061, 105.3262] },
  { name: 'Đại lý Sơn Thủy', address: 'Khu 5, thị trấn Cao Phong', region: 'Cao Phong', at: [20.6983, 105.3211], note: 'Gọi trước 15 phút, hàng để ở cửa sau' },
  { name: 'Cửa hàng vật liệu xây dựng và đồ gia dụng Hùng Mạnh', address: 'Xóm Bãi Sét, xã Tây Phong, huyện Cao Phong, tỉnh Hòa Bình', region: 'Cao Phong', at: [20.6862, 105.3345] },
  { name: 'Quán Bà Tám', address: 'Xã Thu Phong', region: 'Cao Phong', at: [20.7385, 105.3331] },
  { name: 'Minimart Hoa Cam', address: 'Khu 1, thị trấn Cao Phong', region: 'Cao Phong', at: [20.7132, 105.3304] },
  { name: 'Tạp hóa Chung Thủy', address: 'Xã Dũng Phong', region: 'Cao Phong', at: [20.6651, 105.3389] },
  { name: 'Siêu thị mini Mường Khến', address: 'Khu 2, thị trấn Mãn Đức', region: 'Tân Lạc', at: [20.6209, 105.2736] },
  { name: 'Đại lý nước giải khát Tuấn Vân', address: 'Khu 6, thị trấn Mãn Đức', region: 'Tân Lạc', at: [20.6153, 105.2822], note: 'Đường nhỏ, đỗ xe ngoài ngõ' },
  { name: 'Tạp hóa Phú Cường', address: 'Xã Phú Cường', region: 'Tân Lạc', at: [20.6425, 105.2217] },
  { name: 'Cửa hàng Lâm Oanh', address: 'Phố Lâm Hóa, thị trấn Vụ Bản', region: 'Lạc Sơn', at: [20.4631, 105.4441] },
  { name: 'Tạp hóa Bình Minh', address: 'Phố Hữu Nghị, thị trấn Vụ Bản', region: 'Lạc Sơn', at: [20.4702, 105.4503] },
  { name: 'Đại lý bia Hải Yến', address: 'Xã Nhân Nghĩa', region: 'Lạc Sơn', at: [20.4954, 105.4087] },
  { name: 'Quán Ngã Ba Xưa', address: 'Xã Thượng Cốc', region: 'Lạc Sơn', at: [20.5077, 105.4262] },
  { name: 'Homestay Bản Lác', address: 'Bản Lác 1, xã Chiềng Châu', region: 'Mai Châu', at: [20.6564, 105.0731] },
  { name: 'Nhà hàng Thung Nai', address: 'Tiểu khu 2, thị trấn Mai Châu', region: 'Mai Châu', at: [20.6659, 105.0817] },
  { name: 'Tạp hóa Ngần Hoa', address: 'Xã Tòng Đậu', region: 'Mai Châu', at: [20.7004, 105.0921] },
  { name: 'Cửa hàng Đồng Bảng', address: 'Xã Đồng Tân', region: 'Mai Châu', at: [20.7205, 105.1102], note: 'Chỉ nhận hàng buổi sáng' },
  { name: 'Đại lý Vân Mai', address: 'Xã Vạn Mai', region: 'Mai Châu', at: [20.5951, 105.0612] },
  { name: 'Tạp hóa Kim Ngân', address: 'Thị trấn Bo', region: 'Kim Bôi', at: [20.6707, 105.5352] },
  { name: 'Cửa hàng Suối Khoáng', address: 'Xã Vĩnh Đồng', region: 'Kim Bôi' },
  { name: 'Đại lý Thành Đạt', address: 'Xã Mỵ Hòa', region: 'Kim Bôi', at: [20.6093, 105.6024] },
  { name: 'Tạp hóa Lương Sơn', address: '', region: '' },
  { name: 'Quán Cầu Vai Réo', address: 'Xã Phú Thành', region: '' },
];

export const DEMO_REGIONS = [
  { name: 'Mai Châu', aliases: [], weekdays: [2, 5] },
  { name: 'Cao Phong', aliases: [], weekdays: [1, 4] },
  { name: 'Tân Lạc', aliases: [], weekdays: [3, 6] },
  { name: 'Kim Bôi', aliases: ['Lương Sơn'], weekdays: [] },
  { name: 'Lạc Sơn', aliases: [], weekdays: [3, 6] },
];

/** The shop of every invoice, and what KiotViet says about it. */
export const DEMO_INVOICES: [shop: number, note: string][] = [
  [0, ''], [1, 'Thu hộ 1.250.000'], [2, ''], [3, ''], [4, 'Hàng dễ vỡ'], [5, ''],
  [6, ''], [7, ''], [8, 'Giao trước 11 giờ'], [9, ''], [10, ''], [11, ''], [11, 'Giao cùng đơn trước'],
  [13, ''], [14, 'Thu hộ 3.480.000'], [15, ''], [16, ''], [17, ''], [17, ''],
  [18, ''], [19, ''], [20, ''], [21, 'Khách mới'],
  [12, ''], [3, 'Giao lại'], [22, ''], [0, 'Đổi 2 thùng lỗi'], [14, ''], [6, ''],
];
