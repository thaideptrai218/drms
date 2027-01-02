import { expect, test } from '@playwright/test';
import { button, signIn } from './driving';

test('a place is suggested while an address is typed, and its region is found', async ({ page }) => {
  await signIn(page, 'kho');
  await page.goto('/khach/moi');
  await page.getByLabel('Tên khách').fill('Cửa hàng địa chỉ');
  await page.getByLabel('Số nhà, đường, thôn xóm').fill('Xóm Mẫu');
  await page.getByLabel('Tỉnh, thành phố').pressSequentially('phu tho');
  await page.screenshot({ path: 'test-results/province-list.png' });
  await page.getByRole('option', { name: 'Tỉnh Phú Thọ' }).click();
  await expect(page.getByLabel('Tỉnh, thành phố')).toHaveValue('Tỉnh Phú Thọ');
  await page.getByLabel('Phường, xã').pressSequentially('kim boi');
  const ward = page.getByRole('option', { name: 'Xã Kim Bôi' });
  await expect(ward).toBeVisible();
  await page.screenshot({ path: 'test-results/customer-address.png', fullPage: true });
  const field = page.getByRole('combobox', { name: 'Phường, xã' });
  await field.press('ArrowDown');
  await field.press('Enter');
  await expect(field).toHaveValue('Xã Kim Bôi');
  await expect(ward).toBeHidden();
  await button(page, 'Lưu khách').click();
  await expect(page.getByText('Xóm Mẫu, Xã Kim Bôi, Tỉnh Phú Thọ')).toBeVisible();
  await page.screenshot({ path: 'test-results/customer-place.png', fullPage: true });
});
