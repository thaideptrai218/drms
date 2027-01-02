import { expect, type Page, test } from '@playwright/test';
import { button, deliver, delivered, onServer, signIn } from './driving';

const next = (page: Page, name: string) => expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();
const stand = (page: Page, latitude: number) => page.context().setGeolocation({ latitude, longitude: 105.34, accuracy: 10 });
/** Screens that are offered only after something changed. */
const open = (page: Page, part: string) => page.evaluate((to) => void (window.location.hash = to), part);

test('the way changes during the trip, with and without a network', async ({ context, page }) => {
  await context.grantPermissions(['geolocation']);
  await stand(page, 20.78);
  // Ten in the morning of the real day, so that "back by" means the same at any hour.
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  await page.clock.setFixedTime(new Date(`${today}T10:00:00+07:00`));
  await signIn(page, 'taixe.hai');
  await page.getByRole('link', { name: /Lạc Sơn/ }).click();
  await page.getByRole('link', { name: 'Chuẩn bị đi giao' }).click();
  await expect(page.getByText('Đã tải đủ tuyến, mất mạng vẫn dùng được')).toBeVisible({ timeout: 30_000 });
  await button(page, 'Bắt đầu đi giao').click();
  await delivered(page, 0);

  // In order, so nobody asks anything.
  await deliver(page);
  await delivered(page, 1);
  await expect(button(page, 'Tính lại')).toBeHidden();
  await next(page, 'Cửa hàng KH7');

  // KH7 is far and KH8 is close by: the roads say so too.
  await button(page, 'Cả tuyến').click();
  const way = page.locator('path.way');
  await expect(way).toHaveAttribute('d', /^M.+L/);
  const list = page.getByRole('region', { name: 'Danh sách điểm giao' });
  const tall = (await list.boundingBox())!.height;
  // A tap on the map tells who that is, and makes room for it.
  // Neighbours overlap here, and the map itself looks for the nearest.
  await page.locator('svg.m text', { hasText: /^3$/ }).click({ force: true });
  await expect(page.getByRole('group', { name: 'Cửa hàng KH8' }).getByRole('button', { name: 'Giao trước' })).toBeVisible();
  await page.screenshot({ path: 'test-results/stop-card.png' });
  await button(page, 'Đóng').click();
  await button(page, 'Mở danh sách').click();
  await expect.poll(async () => (await list.boundingBox())!.height).toBe(tall);
  await button(page, 'Thu gọn danh sách').click();
  await expect.poll(async () => (await list.boundingBox())!.height).toBe(96);
  const head = (await page.getByRole('heading', { name: 'Còn 4 điểm' }).boundingBox())!;
  await page.mouse.move(head.x + 20, head.y + 10);
  await page.mouse.down();
  await page.mouse.move(head.x + 20, head.y - 150, { steps: 5 });
  await page.mouse.move(head.x + 20, head.y + 10 - (tall - 96), { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await list.boundingBox())!.height).toBeGreaterThanOrEqual(tall);
  await open(page, 'tinh-lai');
  await expect(page.getByRole('radio', { name: /Thứ tự mới/ })).toBeChecked();
  await expect(page.getByText('Từ chỗ đang đứng')).toBeVisible();
  await button(page, 'Đổi sang thứ tự mới').click();
  await next(page, 'Cửa hàng KH8');
  await button(page, 'Hoàn tác').click();
  await next(page, 'Cửa hàng KH7');

  // Four stops take about three hours.
  await page.getByRole('button', { name: /Về kho khoảng/ }).click();
  await page.getByLabel('Muốn về tới kho lúc').fill('18:00');
  await button(page, 'Tính xem có kịp không').click();
  await expect(page.getByText('Kịp. Ghé đủ 4 điểm')).toBeVisible();
  await page.getByLabel('Muốn về tới kho lúc').fill('12:30');
  await button(page, 'Tính xem có kịp không').click();
  await page.getByRole('button', { name: /Xem \d điểm để lại/ }).click();
  await expect(page.getByRole('checkbox', { name: /KH9/ })).toBeChecked();
  await button(page, 'Quay lại').click();

  // No network: an order of the phone's own, and two far stops left for tomorrow.
  await expect(page.getByRole('button', { name: /\d kết quả/ })).toBeHidden({ timeout: 30_000 });
  await context.setOffline(true);
  // An answer about the roads is used again for a minute.
  await page.clock.setFixedTime(new Date(`${today}T10:05:00+07:00`));
  await open(page, 'tinh-lai');
  // The app itself waits up to 5 seconds for a position.
  await expect(page.getByText('Số tạm tính theo đường chim bay')).toBeVisible({ timeout: 15_000 });
  await button(page, 'Đổi sang thứ tự mới').click();
  await next(page, 'Cửa hàng KH8');
  await open(page, 'de-hom-khac');
  for (const code of ['KH7', 'KH9']) await page.getByRole('checkbox', { name: new RegExp(code) }).click();
  await button(page, 'Chọn ngày cho 2 điểm').click();
  await expect(page.getByText('Tạm tính theo đường chim bay')).toBeVisible();
  await page.getByRole('radio', { name: /Chuyến mai/ }).click();
  await button(page, 'Để lại 2 điểm').click();
  await next(page, 'Cửa hàng KH8');
  await expect(page.getByText('2 kết quả lưu trên máy')).toBeVisible();
  expect((await onServer('/lac-son')).moved).toEqual([]);

  await context.setOffline(false);
  await page.reload();
  await expect(page.getByRole('button', { name: /\d kết quả/ })).toBeHidden({ timeout: 60_000 });
  const { events, moved } = await onServer('/lac-son');
  expect(events.map(({ outcome, verdict }) => `${outcome} ${verdict}`)).toEqual(['delivered applied', 'postponed applied', 'postponed applied']);
  expect(moved.toSorted()).toEqual(['HD7', 'HD9']);
  // The order was only a sketch, and now the road service can be asked.
  await expect(button(page, 'Tính lại')).toBeVisible();
  await button(page, 'Không cần').click();

  await deliver(page);
  await deliver(page);
  await expect(page.getByText('2 đơn mang về kho')).toBeVisible();
  await expect(button(page, 'Đã về kho, kết thúc chuyến')).toBeEnabled({ timeout: 30_000 });
  await button(page, 'Đã về kho, kết thúc chuyến').click();
  await page.waitForURL('**/chuyen');
  expect((await onServer('/lac-son')).moved).toHaveLength(2);
});
