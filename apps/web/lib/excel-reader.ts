import { MAX_IMPORT_BYTES, readCsv, SheetError } from '@drms/shared';

/**
 * Reads a CSV file, or the first sheet of an Excel file, on the phone itself; only the needed
 * columns leave it. A failure is a SheetError whose message can be shown as is.
 */
export async function readExcel<Row>(file: File, readTable: (table: unknown[][]) => Row[]): Promise<Row[]> {
  if (file.size > MAX_IMPORT_BYTES) throw new SheetError('File lớn hơn 5 MB. Xuất ít ngày hơn rồi nhập từng file.');
  const rows = readTable(/\.csv$/i.test(file.name) ? await readText(file) : await readZip(file));
  if (!rows.length) throw new SheetError('File không có dòng nào. Kiểm tra lại khoảng ngày khi xuất từ KiotViet.');
  return rows;
}

async function readZip(file: File): Promise<unknown[][]> {
  try {
    // An .xlsx file is a zip. Old .xls files, photos and files behind a password are not.
    const [p, k] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    if (p !== 0x50 || k !== 0x4b) throw new Error('not a zip');
    // Loaded only when a file is chosen, so other screens stay light.
    const { readSheet } = await import('read-excel-file/browser');
    return await readSheet(file);
  } catch {
    throw new SheetError('Không đọc được file này. Chọn file .xlsx tải từ KiotViet, chưa mở ra sửa hay đặt mật khẩu.');
  }
}

async function readText(file: File): Promise<string[][]> {
  try {
    return readCsv(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
  } catch {
    // Another encoding would import broken names without anybody noticing.
    throw new SheetError('File CSV này không lưu dạng UTF-8 nên chữ có dấu sẽ sai. Trong Excel chọn lưu kiểu "CSV UTF-8", hoặc lưu thành .xlsx.');
  }
}
