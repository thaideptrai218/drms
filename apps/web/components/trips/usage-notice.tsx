'use client';

import { routingUsageSchema, usageLevel } from '@drms/shared';
import Link from 'next/link';
import { Icon } from '@/components/ui/icon';
import { useResource } from '@/lib/use-resource';

/** Says early that the free allowance of the road service runs out, while there is time to plan. */
export function UsageNotice() {
  const { data } = useResource('/routing/usage', routingUsageSchema);
  const level = data ? usageLevel(data) : 0;
  if (!level || !data?.ready) return null;
  return (
    <Link className="warnbar" style={{ borderRadius: 12 }} href="/cai-dat/luot-tinh-duong">
      <Icon name="warn" />
      <span className="g">{level === 100 ? 'Hết lượt tính đường của tháng' : `Đã dùng ${level}% lượt tính đường của tháng`}</span>
      <Icon name="next" />
    </Link>
  );
}
