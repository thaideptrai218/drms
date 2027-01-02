import { expect, type Page, test } from '@playwright/test';
import { button, deliver, delivered, heading, onServer, signIn } from './driving';

const next = (page: Page, name: string) => expect(heading(page)).toContainText(name);
const tap = (page: Page, name: string) => page.locator(`[data-stop="${name}"]`).click({ force: true });
const stand = (page: Page, latitude: number) => page.context().setGeolocation({ latitude, longitude: 105.34, accuracy: 10 });

test('the way changes during the trip, with and without a network', async ({ context, page }) => {
  await context.grantPermissions(['geolocation']);
  await stand(page, 20.78);
  // Ten in the morning of the real day, so that "back by" means the same at any hour.
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  await page.clock.setFixedTime(new Date(`${today}T10:00:00+07:00`));
  await signIn(page, 'taixe.hai');
  await page.getByRole('link', { name: /Lạc Sơn/ }).click();
  // A decided order shows its roads without being asked.
  const way = page.locator('path.way');
  await page.getByRole('link', { name: 'Xem lộ trình' }).click();
  await expect(way).toHaveAttribute('d', /^M.+L/);
  await page.screenshot({ path: 'test-results/route-result.png' });
  await page.getByRole('link', { name: 'Quay lại' }).click();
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
  await expect(way).toHaveAttribute('d', /^M.+L/);
  const list = page.getByRole('region', { name: 'Danh sách điểm giao' });
  const tall = (await list.boundingBox())!.height;
  // A tap on the map tells who that is, and makes room for it.
  // Neighbours overlap here, and the map itself looks for the nearest.
  await page.locator('svg.m text', { hasText: /^3$/ }).click({ force: true });
  const card = page.getByRole('group', { name: 'Cửa hàng KH8' });
  await expect(card.getByText(/^\d+\.\d+, ?\d+\.\d+$/)).toBeVisible();
  await page.screenshot({ path: 'test-results/stop-card.png' });
  await card.getByRole('button', { name: 'Xem chi tiết' }).click();
  await expect(page.getByRole('heading', { name: 'Cửa hàng KH8', level: 1 })).toBeVisible();
  await page.screenshot({ path: 'test-results/stop-detail.png' });
  await button(page, 'Xem ảnh lớn').click();
  const viewer = page.getByRole('dialog', { name: 'Ảnh Cửa hàng KH8' });
  await button(page, 'Phóng to').click();
  await expect(viewer.getByText('160%')).toBeVisible();
  await viewer.locator('.stage').dblclick();
  await expect(viewer.getByText('100%')).toBeVisible();
  await page.screenshot({ path: 'test-results/photo-viewer.png' });
  await button(page, 'Đóng ảnh').click();
  await expect(viewer).toBeHidden();
  // Looking at a stop does not make it the next one.
  await button(page, 'Quay lại').click();
  await next(page, 'Cửa hàng KH7');
  await page.screenshot({ path: 'test-results/whole-route.png' });
  await button(page, 'Thu gọn danh sách').click();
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
  await button(page, 'Tính lại đường').click();
  await expect(page.getByRole('radio', { name: /Thứ tự mới/ })).toBeChecked();
  await expect(page.getByText('Từ chỗ đang đứng')).toBeVisible();
  await button(page, 'Đổi sang thứ tự mới').click();
  await next(page, 'Cửa hàng KH8');
  await button(page, 'Hoàn tác').click();
  await next(page, 'Cửa hàng KH7');

  // By hand on the map, where a second tap takes a stop out again.
  await button(page, 'Chạm bản đồ').click();
  await tap(page, 'Cửa hàng KH9');
  await tap(page, 'Cửa hàng KH8');
  await expect(page.getByText('Đã chọn 2 trên 4 điểm')).toBeVisible();
  await page.screenshot({ path: 'test-results/tap-order.png' });
  await tap(page, 'Cửa hàng KH9');
  await expect(page.getByText('Đã chọn 1 trên 4 điểm')).toBeVisible();
  await button(page, 'Đi theo thứ tự này').click();
  await next(page, 'Cửa hàng KH8');
  await button(page, 'Hoàn tác').click();
  await next(page, 'Cửa hàng KH7');

  // No network: an order of the phone's own.
  await expect(page.getByRole('button', { name: /\d kết quả/ })).toBeHidden({ timeout: 30_000 });
  await context.setOffline(true);
  // An answer about the roads is used again for a minute.
  await page.clock.setFixedTime(new Date(`${today}T10:05:00+07:00`));
  await button(page, 'Tính lại đường').click();
  // The app itself waits up to 5 seconds for a position.
  await expect(page.getByText('Số tạm tính theo đường chim bay')).toBeVisible({ timeout: 15_000 });
  await button(page, 'Đổi sang thứ tự mới').click();
  await next(page, 'Cửa hàng KH8');
  await deliver(page);
  await expect(page.getByText('1 kết quả lưu trên máy')).toBeVisible();

  await context.setOffline(false);
  await page.reload();
  await expect(page.getByRole('button', { name: /\d kết quả/ })).toBeHidden({ timeout: 60_000 });
  const { events } = await onServer('/lac-son');
  expect(events.map(({ outcome, verdict }) => `${outcome} ${verdict}`)).toEqual(['delivered applied', 'delivered applied']);
  // The order was only a sketch, and now the road service can be asked.
  await expect(button(page, 'Tính lại')).toBeVisible();
  await button(page, 'Không cần').click();

  for (let left = 3; left; left -= 1) await deliver(page);
  await expect(button(page, 'Đã về kho, kết thúc chuyến')).toBeEnabled({ timeout: 30_000 });
  await button(page, 'Đã về kho, kết thúc chuyến').click();
  await page.waitForURL('**/chuyen');
});
