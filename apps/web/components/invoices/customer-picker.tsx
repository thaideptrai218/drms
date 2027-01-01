'use client';

import { type CustomerListItem, customerListSchema } from '@drms/shared';
import { useState } from 'react';
import { CustomerSummary } from '@/components/customers/customer-list';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SearchBox } from '@/components/ui/search-box';
import { usePages } from '@/lib/use-pages';

interface CustomerPickerProps {
  onPick: (customer: CustomerListItem) => void;
  onNew: () => void;
  onBack: () => void;
}

export function CustomerPicker({ onPick, onNew, onBack }: CustomerPickerProps) {
  const [search, setSearch] = useState('');
  const { data, error, loading, hasMore, loadingMore, more } = usePages(`/customers?${new URLSearchParams({ search })}`, customerListSchema);
  return (
    <>
      <ScreenHeader title="Chọn khách" onBack={onBack} />
      <div className="pad" style={{ paddingBottom: 12 }}>
        <SearchBox label="Tìm khách" placeholder="Tên, số điện thoại, địa chỉ" initial="" onSearch={setSearch} />
      </div>
      <div className="scroll list" aria-busy={loading}>
        {error && <Notice icon="warn">{error}</Notice>}
        <button type="button" className="tr" style={{ color: 'var(--go)', minHeight: 64 }} onClick={onNew}>
          <Icon name="plus" />
          <b>Khách mới</b>
        </button>
        {data?.items.map((customer) => (
          <button key={customer.id} type="button" className="tr" onClick={() => onPick(customer)}>
            <CustomerSummary customer={customer} />
          </button>
        ))}
        {data?.items.length === 0 && search && (
          <p className="pad mut" style={{ paddingTop: 16 }}>Không có khách nào khớp. Thử gõ ít chữ hơn, hoặc thêm khách mới.</p>
        )}
        {hasMore && (
          <Button variant="text" onClick={more} disabled={loadingMore}>
            {loadingMore ? 'Đang tải' : 'Xem thêm'}
          </Button>
        )}
      </div>
    </>
  );
}
