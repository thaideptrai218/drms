import { expect, type Page } from '@playwright/test';

interface ServerState {
  trip: string;
  events: { id: string; invoiceId: string; outcome: string; verdict: string }[];
}
export const onServer = async (path = '/'): Promise<ServerState> => (await fetch(`http://127.0.0.1:4101${path}`)).json() as Promise<ServerState>;
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

export async function signIn(page: Page, username: string) {
  await page.goto('/dang-nhap');
  await page.getByLabel('Tên đăng nhập').fill(username);
  await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('mat-khau-thu');
  await button(page, 'Đăng nhập').click();
  await page.waitForURL('**/chuyen');
}
/** The stop that is next, in the list under the map. */
export const heading = (page: Page) => page.getByRole('region', { name: 'Danh sách điểm giao' }).getByRole('button', { name: /^Đang tới/ });
export async function deliver(page: Page) {
  await heading(page).click();
  await button(page, 'Đã đến nơi').click();
  await button(page, 'Đã giao').click();
  await button(page, 'Xác nhận đã giao').click();
  await expect(page.getByRole('dialog')).toBeHidden();
}
export const delivered = (page: Page, count: number) => expect(page.getByText(`${count} / 5 đơn đã giao`)).toBeVisible();
