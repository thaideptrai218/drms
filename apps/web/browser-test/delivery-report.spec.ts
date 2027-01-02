import { expect, test } from '@playwright/test';
import { button, onServer, signIn } from './driving';

test('the office looks up a day and follows one paper to its history', async ({ page }) => {
  await signIn(page, 'kho');
  await page.goto('/bao-cao');
  await button(page, 'Bộ lọc').click();
  await page.getByLabel('Từ ngày').fill('2027-01-03');
  await page.getByLabel('Đến ngày').fill('2027-01-02');
  await expect(page.getByText('Ngày cuối phải sau ngày đầu.')).toBeVisible();
  await expect(button(page, 'Áp dụng')).toBeDisabled();
  await page.getByLabel('Từ ngày').fill('2027-01-02');
  await button(page, 'Áp dụng').click();
  await expect(page.getByText('1 trên 2 đơn đã giao')).toBeVisible();
  await expect(page.getByText('Mang về kho')).toBeVisible();
  await page.getByRole('link', { name: /Hôm trước/ }).click();
  await page.waitForURL('**/chuyen/*');

  const back = (await onServer('/hom-truoc')).events.find(({ outcome }) => outcome === 'failed')!;
  await page.goto(`/hoa-don/${back.invoiceId}`);
  await expect(page.getByRole('heading', { name: 'Lịch sử giao' })).toBeVisible();
  await expect(page.getByText('Hôm trước, không có GPS')).toBeVisible();
});
