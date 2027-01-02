'use client';

import { type CustomerListItem, formatPhone } from '@drms/shared';
import type { ReactNode } from 'react';
import { formatPlace } from '@/lib/format-place';
import { CustomerPhoto } from './customer-photo';

/** What one customer looks like in the book and when choosing. */
export function CustomerSummary({ customer, trailing }: { customer: CustomerListItem; trailing?: ReactNode }) {
  const { id, name, address, region, phone, photo, hasLocation, linkState } = customer;
  return (
    <>
      <CustomerPhoto customerId={id} photo={photo} />
      <span className="g">
        <b className="ln">{name}</b>
        <span className="s mut ln">{formatPlace(address, region) || 'Chưa có địa chỉ'}</span>
        {phone && <span className="s mut num ln">{formatPhone(phone)}</span>}
        {linkState === 'conflict' ? (
          <span className="s w ln">Vị trí trong KiotViet khác chỗ đã lưu</span>
        ) : (
          !hasLocation && <span className="s w ln">{linkState === 'waiting' ? 'Đang chờ lấy tọa độ' : 'Chưa có tọa độ'}</span>
        )}
      </span>
      {trailing}
    </>
  );
}
