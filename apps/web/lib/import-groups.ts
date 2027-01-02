import type { ImportItem, ImportKind, ImportWarning } from '@drms/shared';

export interface ImportGroup {
  id: string;
  title: string;
  hint?: string;
  items: ImportItem[];
}

const THING: Record<ImportKind, string> = { customers: 'khách', invoices: 'hóa đơn' };

const WARNING: Record<ImportWarning, { title: (n: number, thing: string) => string; hint?: string }> = {
  'not-changed': { title: (n) => `${n} hóa đơn KiotViet vừa đổi, ở đây giữ nguyên`, hint: 'Tờ này không còn chờ giao nên không tự sửa. Kiểm tra lại từng tờ.' },
  'no-location': { title: (n) => `${n} hóa đơn chưa có tọa độ`, hint: 'File hóa đơn không có vị trí. Nhập file khách, hoặc thêm tọa độ cho từng khách.' },
  'other-address': { title: (n) => `${n} hóa đơn giao tới địa chỉ khác`, hint: 'Khác địa chỉ của khách nên không dùng tọa độ cửa hàng.' },
  'same-phone': { title: (n) => `${n} khách mới trùng số điện thoại`, hint: 'Vẫn nhập. Có thể là một khách có hai mã.' },
  'phone-odd': { title: (n) => `${n} số điện thoại lạ`, hint: 'Ô có hai số thì chỉ lấy số đầu. Kiểm tra lại trước khi gọi.' },
  'phone-fixed': { title: (n) => `${n} số điện thoại thiếu số 0`, hint: 'Đã thêm số 0 ở đầu.' },
  'region-unknown': { title: (n, thing) => `${n} ${thing} chưa có khu vực`, hint: 'Vẫn nhập. Điền Khu vực và Phường/Xã trên KiotViet rồi nhập lại, hoặc sửa trong Sổ khách.' },
  'no-link': { title: (n) => `${n} khách không có vị trí trong Ghi chú`, hint: 'Vẫn nhập. Ghi chú trong KiotViet nhận link Google Maps hoặc tọa độ dạng 20.8245, 105.3391. Cũng có thể thêm sau trong Sổ khách.' },
  'new-customer': { title: (n) => `${n} khách mới, tạo luôn từ hóa đơn`, hint: 'Lấy tên, số điện thoại, địa chỉ, khu vực' },
};

/** Sorts the lines of a file by what the person needs to know, most useful first. Empty groups are left out. */
export function groupItems(items: readonly ImportItem[], kind: ImportKind) {
  const thing = THING[kind];
  const pick = (id: string, title: (n: number) => string, test: (item: ImportItem) => boolean, hint?: string): ImportGroup[] => {
    const found = items.filter(test);
    return found.length ? [{ id, title: title(found.length), hint, items: found }] : [];
  };
  const warned = (warning: ImportWarning) =>
    pick(warning, (n) => WARNING[warning].title(n, thing), (item) => item.warnings.includes(warning), WARNING[warning].hint);

  return {
    good: [
      ...pick('new', (n) => `${n} ${thing} mới`, (item) => item.outcome === 'new'),
      ...warned('new-customer'),
      ...pick('updated', (n) => `${n} ${thing} đã có, cập nhật thêm`, (item) => item.outcome === 'updated', kind === 'customers' ? 'Không ghi đè ảnh và tọa độ đang có' : undefined),
    ],
    check: [
      ...pick('rejected', (n) => `${n} dòng không nhập được`, (item) => item.outcome === 'rejected', 'Sửa trên KiotViet rồi nhập lại file. Các dòng khác vẫn nhập.'),
      ...pick('cancelled', (n) => `${n} hóa đơn hủy theo KiotViet`, (item) => item.outcome === 'cancelled', 'KiotViet đã hủy, ở đây còn chờ giao.'),
      ...(['not-changed', 'no-location', 'other-address', 'same-phone', 'phone-odd', 'region-unknown', 'no-link', 'phone-fixed'] as const).flatMap(warned),
    ],
    skipped: [
      ...pick('unchanged', (n) => `${n} ${thing} đã nhập trước đó`, (item) => item.outcome === 'unchanged'),
      ...pick('already-cancelled', (n) => `${n} hóa đơn đã hủy trên KiotViet`, (item) => item.outcome === 'already-cancelled'),
    ],
  };
}

/** How many records the import would touch. */
export const countChanges = (items: readonly ImportItem[]) =>
  items.filter(({ outcome }) => outcome === 'new' || outcome === 'updated' || outcome === 'cancelled').length;
