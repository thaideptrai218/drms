import { type BrowserContext, expect, type Page, test } from '@playwright/test';

interface ServerState {
  trip: string;
  events: { id: string; outcome: string; verdict: string }[];
}
const onServer = async (): Promise<ServerState> => (await fetch('http://127.0.0.1:4101')).json() as Promise<ServerState>;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function signIn(page: Page) {
  await page.goto('/dang-nhap');
  await page.getByLabel('Tên đăng nhập').fill('taixe');
  await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('mat-khau-thu');
  await button(page, 'Đăng nhập').click();
  await page.waitForURL('**/chuyen');
}
async function deliver(page: Page) {
  await button(page, 'Đã đến nơi').click();
  await button(page, 'Đã giao').click();
  await button(page, 'Xác nhận đã giao').click();
  await expect(page.getByRole('dialog')).toBeHidden();
}
const delivered = (page: Page, count: number) => expect(page.getByText(`${count} / 5 đơn đã giao`)).toBeVisible();

test('a trip without a network loses nothing and counts nothing twice', async ({ context, page }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 20.7, longitude: 105.3, accuracy: 10 });
  // Anything our own security policy blocks is said only here.
  const blocked: string[] = [];
  page.on('console', (message) => void (message.text().includes('Content Security Policy') && blocked.push(message.text())));
  await signIn(page);
  await page.getByRole('link', { name: /Tân Lạc/ }).click();
  await page.getByRole('link', { name: 'Chuẩn bị đi giao' }).click();
  await expect(page.getByText('Đã tải đủ tuyến, mất mạng vẫn dùng được')).toBeVisible({ timeout: 30_000 });
  await button(page, 'Bắt đầu đi giao').click();
  await delivered(page, 0);

  expect(blocked).toEqual([]);

  await context.setOffline(true);
  await page.close();
  const again = await context.newPage();
  // The address people start from, not the driving screen itself.
  await again.goto('/chuyen');
  await delivered(again, 0);
  for (let count = 1; count <= 3; count += 1) {
    await deliver(again);
    await delivered(again, count);
  }
  await expect(again.getByText('3 kết quả lưu trên máy')).toBeVisible();
  expect((await onServer()).events).toHaveLength(0);

  // Closed a second time with everything unsent, then a network that swallows every first answer.
  await again.close();
  const seen = await loseFirstAnswers(context);
  await context.setOffline(false);
  const online = await context.newPage();
  await online.goto('/tai-xe');
  await delivered(online, 3);
  await expect(online.getByRole('button', { name: /\d kết quả/ })).toBeHidden({ timeout: 60_000 });
  const { events } = await onServer();
  expect(events.map(({ outcome, verdict }) => `${outcome} ${verdict}`)).toEqual(Array(3).fill('delivered applied'));
  expect([...seen.values()]).toEqual([2, 2, 2]);

  // What cannot be delivered, a correction, and the way home.
  await button(online, 'Đã đến nơi').click();
  await button(online, 'Không giao được').click();
  await online.getByRole('radio', { name: 'Khách vắng' }).click();
  await online.getByRole('radio', { name: 'Hẹn ngày khác' }).click();
  await button(online, 'Lưu, sang điểm tiếp theo').click();
  await button(online, 'Hoàn tác').click();
  await expect(online.getByRole('heading', { name: 'Cửa hàng KH4' })).toBeVisible();
  await deliver(online);
  await button(online, 'Cả tuyến').click();
  await button(online, 'Kết thúc').click();
  await expect(online.getByText('1 đơn mang về kho')).toBeVisible();
  await button(online, 'Đã về kho, kết thúc chuyến').click();
  await online.waitForURL('**/chuyen');
  await expect(online.getByRole('heading', { name: 'Đã xong' })).toBeVisible();
  // Nothing about customers stays behind.
  expect(await online.evaluate(() => caches.has('tai-xe'))).toBe(false);
});

/** The server gets each result but the phone never hears so the first time. Returns how often each was sent. */
async function loseFirstAnswers(context: BrowserContext) {
  const seen = new Map<string, number>();
  await context.route('**/api/trips/*/events', async (route) => {
    const { id } = route.request().postDataJSON() as { id: string };
    const times = (seen.get(id) ?? 0) + 1;
    seen.set(id, times);
    const response = await route.fetch();
    return times === 1 ? route.abort() : route.fulfill({ response });
  });
  return seen;
}
