import { expect, test } from '@playwright/test';
import { button, signIn } from './driving';

test('the office plans the week and reads a file that is not from KiotViet', async ({ page }) => {
  await signIn(page, 'admin');

  // The first region, served on every day of the week, and a holiday for everybody else.
  await page.goto('/cai-dat/khu-vuc/moi');
  await page.getByLabel('Tên khu vực').fill('Mai Châu');
  for (const day of ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']) await button(page, day).click();
  await button(page, 'Lưu khu vực').click();
  await page.waitForURL('**/cai-dat/khu-vuc');
  await page.goto('/chuyen/tao');
  // Nobody there waits for anything, so the list does not offer it.
  await expect(page.getByText('Chưa có khu vực nào có đơn chờ giao.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Mai Châu/ })).toBeHidden();
  await page.goto('/cai-dat/lich-giao');
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  await page.getByLabel('Ngày', { exact: true }).fill(today);
  await page.getByLabel('Ghi chú').fill('Kiểm kho');
  await button(page, 'Thêm vào lịch').click();
  await expect(page.getByText('Cả kho, Kiểm kho')).toBeVisible();
  await page.goto('/chuyen/tao');
  await expect(page.getByText('Ngày này kho nghỉ giao: Kiểm kho')).toBeVisible();
  await expect(page.getByText('Có trong lịch giao ngày này')).toBeHidden();
  // A day further away shows on the button that chose it.
  const later = new Date(Date.parse(today) + 9 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Chọn ngày khác').fill(later);
  await expect(page.locator('.pickday')).toContainText(`${later.slice(8)}/${later.slice(5, 7)}`);

  await page.goto('/cai-dat/luot-tinh-duong');
  await page.getByLabel('Dừng ở bao nhiêu giao dịch').fill('70000');
  await button(page, 'Lưu trần').click();
  await expect(page.getByText('Tối đa 60000 giao dịch')).toBeVisible();
  await page.getByLabel('Dừng ở bao nhiêu giao dịch').fill('4000');
  await button(page, 'Lưu trần').click();
  await expect(page.getByText('trên 4.000 giao dịch')).toBeVisible();

  const csv = 'Mã KH;Khách;SĐT;Nơi giao\nKHCSV1;Tạp hóa Hoa;0900000009;Chợ Mai Châu\n';
  const choose = () => page.locator('input[type=file]').setInputFiles({ name: 'khach.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.goto('/khach/nhap');
  await choose();
  for (const [label, column] of [['Mã khách hàng', 'Mã KH'], ['Tên khách hàng', 'Khách'], ['Điện thoại', 'SĐT'], ['Địa chỉ', 'Nơi giao'], ['Ghi chú', 'File không có cột này']] as const) {
    await page.getByRole('combobox', { name: label, exact: true }).selectOption({ label: column });
  }
  await button(page, 'Xem trước').click();
  await button(page, 'Nhập 1 khách').click();
  await expect(page.getByText('Đã nhập xong. 1 khách mới.')).toBeVisible();
  // The second time the app remembers.
  await page.goto('/khach/nhap');
  await choose();
  await expect(page.getByText('Đọc theo cách ghép cột của bạn.')).toBeVisible();
  await expect(button(page, 'Không có gì mới để nhập')).toBeVisible();

  // A filter counts only once it is applied, and can be dropped without opening the sheet.
  await page.goto('/khach');
  const customer = page.getByRole('link', { name: 'Tạp hóa Hoa' });
  await expect(customer).toBeVisible();
  const sheet = page.getByRole('dialog', { name: 'Bộ lọc' });
  await button(page, 'Bộ lọc').click();
  await button(page, 'Đã ẩn').click();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(customer).toBeVisible();
  await button(page, 'Bộ lọc').click();
  await button(page, 'Đã ẩn').click();
  await button(page, 'Áp dụng').click();
  await expect(sheet).toBeHidden();
  await expect(customer).toBeHidden();
  await button(page, 'Bỏ lọc Đã ẩn').click();
  await expect(customer).toBeVisible();
});
