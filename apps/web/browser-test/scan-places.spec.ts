import { expect, test } from '@playwright/test';
import { button, signIn } from './driving';

test('a place is recognized however it was written', async ({ page }) => {
  await signIn(page, 'taixe.hai');
  await page.getByRole('link', { name: /Chuyến mai/ }).click();
  await page.waitForURL(/\/chuyen\/[0-9a-f-]{36}/);
  const scan = `/chuyen/${/[0-9a-f-]{36}/.exec(page.url())![0]}/quet`;
  // The server of this test opens no links, so a long link has to be read on the phone.
  const shop = '20.650000,105.266667';
  for (const text of [shop, `Cổng sau ${shop}`, `20°39'00.0"N 105°16'00.0"E`, `https://www.google.com/maps?q=${shop}`]) {
    await page.goto(scan);
    await button(page, 'Dán vị trí').click();
    await page.getByLabel('Link Google Maps hoặc tọa độ').fill(text);
    await button(page, 'Tìm khách').click();
    await expect(page.getByRole('heading', { name: 'Cửa hàng KH2' })).toBeVisible();
  }

  await page.goto(scan);
  await button(page, 'Dán vị trí').click();
  await page.getByLabel('Link Google Maps hoặc tọa độ').fill('Nợ 20.500 105.000');
  await button(page, 'Tìm khách').click();
  await expect(page.getByText('Chưa đọc được.')).toBeVisible();
});
