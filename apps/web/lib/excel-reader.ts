import { MAX_IMPORT_BYTES, SheetError } from '@drms/shared';

/**
 * Reads the first sheet of a KiotViet export on the phone itself; only the needed columns leave it.
 * A failure is a SheetError whose message can be shown as is.
 */
export async function readExcel<Row>(file: File, readTable: (table: unknown[][]) => Row[]): Promise<Row[]> {
  if (file.size > MAX_IMPORT_BYTES) throw new SheetError('File lớn hơn 5 MB. Xuất ít ngày hơn rồi nhập từng file.');
  let table: unknown[][];
  try {
    // An .xlsx file is a zip. Old .xls files, photos and files behind a password are not.
    const [p, k] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    if (p !== 0x50 || k !== 0x4b) throw new Error('not a zip');
    // Loaded only when a file is chosen, so other screens stay light.
    const { readSheet } = await import('read-excel-file/browser');
    table = await readSheet(file);
  } catch {
    throw new SheetError('Không đọc được file này. Chọn file .xlsx tải từ KiotViet, chưa mở ra sửa hay đặt mật khẩu.');
  }
  const rows = readTable(table);
  if (!rows.length) throw new SheetError('File không có dòng nào. Kiểm tra lại khoảng ngày khi xuất từ KiotViet.');
  return rows;
}
