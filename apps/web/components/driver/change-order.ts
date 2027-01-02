import { idsOf, orderWith } from '@/lib/offline/driver-view';
import { type Driving, messageOf } from './use-driver';

/** Takes an order the driver chose by hand, and offers the old one for a moment. It is not questioned afterwards. */
export async function changeOrder(driving: Driving, ids: readonly string[], toast: (text: string, undo?: () => void) => void) {
  const { view } = driving;
  const before = orderWith(view, idsOf(view.remaining));
  await driving.reorder(orderWith(view, ids), null);
  await driving.look(null);
  toast('Đã đổi thứ tự', () => void driving.reorder(before).catch((error) => toast(messageOf(error))));
}
