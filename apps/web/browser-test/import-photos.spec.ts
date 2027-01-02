import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { button, signIn } from './driving';

const STORE = 'https://cdn1-retail-images.kiotviet.vn/thu';
const HEADER = 'Mã khách hàng;Tên khách hàng;Điện thoại;Địa chỉ;Ghi chú;Link ảnh';

test('pictures of KiotViet are copied into the app, and a missing one can be tried again', async ({ page }) => {
  const picture = readFileSync('public/icon-512.png');
  let repaired = false;
  await page.route(`${STORE}/**`, (route) => {
    const gone = route.request().url().endsWith('hong.jpg') && !repaired;
    return route.fulfill({ status: gone ? 404 : 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: gone ? '' : picture });
  });
  await signIn(page, 'admin');
  const file = [
    HEADER,
    `KHANH1;Tạp hóa Một;0900000011;Số 1;;${STORE}/mot.jpg`,
    `KHANH2;Tạp hóa Hai;0900000012;Số 2;;${STORE}/hong.jpg`,
    'KHANH3;Tạp hóa Ba;0900000013;Số 3;;https://example.com/ba.jpg',
  ].join('\n');
  const choose = async () => {
    await page.goto('/khach/nhap');
    await page.locator('input[type=file]').setInputFiles({ name: 'khach-anh.csv', mimeType: 'text/csv', buffer: Buffer.from(file) });
  };

  await choose();
  await expect(page.getByText('Sẽ chép ảnh của 2 khách')).toBeVisible();
  await button(page, 'Nhập 3 khách').click();
  await expect(page.getByText('Đã chép 1 ảnh từ KiotViet.')).toBeVisible();
  await expect(page.getByText('1 ảnh chưa lấy được: Tạp hóa Hai.')).toBeVisible();

  // The same file has nothing else to add, yet still brings the picture that is missing.
  repaired = true;
  await choose();
  await button(page, 'Chép 1 ảnh').click();
  await expect(page.getByText('Đã chép 1 ảnh từ KiotViet.')).toBeVisible();
  await expect(page.getByText('chưa lấy được')).toBeHidden();
  await choose();
  await expect(button(page, 'Không có gì mới để nhập')).toBeVisible();

  // What was saved is a real picture.
  await page.goto('/khach');
  const saved = page.getByRole('link', { name: 'Tạp hóa Hai' }).locator('img');
  await expect(saved).toBeVisible();
  await expect.poll(() => saved.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(512);
});
