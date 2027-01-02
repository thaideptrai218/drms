'use client';

import { CUSTOMER_FILTERS, type CustomerFilter, customerListSchema } from '@drms/shared';
import Link from 'next/link';
import { useState } from 'react';
import { CustomerSummary } from '@/components/customers/customer-list';
import { OpenLinks } from '@/components/customers/open-links';
import { TabBar } from '@/components/tab-bar';
import { Button, ButtonLink } from '@/components/ui/button';
import { AppliedFilters, FilterButton } from '@/components/ui/filter';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SearchBox } from '@/components/ui/search-box';
import { apiSend, errorMessage } from '@/lib/api-client';
import { useListStart } from '@/lib/use-list-start';
import { usePages } from '@/lib/use-pages';
import { useRemembered } from '@/lib/use-remembered';

const FILTER: Record<CustomerFilter, string> = {
  all: 'Tất cả',
  'no-location': 'Chưa có tọa độ',
  'check-link': 'Link cần xem',
  'no-photo': 'Chưa có ảnh',
  archived: 'Đã ẩn',
};

export default function CustomersPage() {
  const [search, setSearch] = useRemembered('customers.search', '');
  const [filter, setFilter] = useRemembered<CustomerFilter>('customers.filter', 'all');
  /** Number of links when the person asked to open them. */
  const [opening, setOpening] = useState(0);
  const [problem, setProblem] = useState('');
  const query = new URLSearchParams({ search, filter });
  const { data, error, loading, hasMore, loadingMore, more, reload } = usePages(`/customers?${query}`, customerListSchema);
  const list = useListStart(`${query} ${error || problem}`);

  async function retryLinks() {
    setProblem('');
    try {
      await apiSend('POST', '/customers/links/retry');
      // Offers "Lấy tiếp" again instead of the result of the last run.
      setOpening(0);
      reload();
    } catch (failure) {
      setProblem(errorMessage(failure));
    }
  }

  const options = CUSTOMER_FILTERS.filter((key) => key !== 'check-link' || filter === key || data?.checkLinks).map((value) => ({
    value,
    label: FILTER[value],
    count: value === 'check-link' ? data?.checkLinks : undefined,
  }));
  const filters = {
    groups: { filter: { label: 'Khách cần xem', options } },
    values: { filter },
    defaults: { filter: 'all' as CustomerFilter },
    onApply: (next: { filter: CustomerFilter }) => setFilter(next.filter),
  };
  return (
    <>
      <ScreenHeader title="Sổ khách" subtitle={data && `${data.total} khách`} />
      <div className="scroll" aria-busy={loading}>
        <div className="pad row">
          <ButtonLink variant="outline" href="/khach/nhap" style={{ padding: '0 10px' }}>
            <Icon name="file" />
            Nhập Excel
          </ButtonLink>
          <ButtonLink variant="outline" href="/khach/moi" style={{ padding: '0 10px' }}>
            <Icon name="plus" />
            Thêm khách
          </ButtonLink>
        </div>
        <div className="pad finder">
          <div className="row" style={{ gap: 10 }}>
            <SearchBox label="Tìm khách" placeholder="Tên, số điện thoại, địa chỉ" initial={search} onSearch={setSearch} />
            <FilterButton {...filters} />
          </div>
          <AppliedFilters {...filters} />
        </div>
        <div ref={list} className="list">
          {(opening > 0 || (data?.waitingLinks ?? 0) > 0) && (
            <div className="pad" style={{ paddingTop: 12, paddingBottom: 12 }}>
              {opening ? (
                <OpenLinks waiting={opening} onDone={reload} />
              ) : (
                <div className="tip">
                  <Icon name="pin" />
                  <span>
                    Còn {data!.waitingLinks} link chưa lấy tọa độ.{' '}
                    <button type="button" className="lk" onClick={() => setOpening(data!.waitingLinks)}>
                      Lấy tiếp
                    </button>
                  </span>
                </div>
              )}
            </div>
          )}
          {(error || problem) && (
            <div className="pad" style={{ paddingTop: 12 }} role="alert">
              <Notice icon="warn">
                {error || problem}{' '}
                <button type="button" className="lk" onClick={reload}>
                  Thử lại
                </button>
              </Notice>
            </div>
          )}
          {filter === 'check-link' && data && data.total > 0 && (
            <p className="pad s mut" style={{ paddingTop: 12 }}>
              Mở từng khách để chọn lại vị trí.{' '}
              <button type="button" className="lk" onClick={retryLinks}>
                Mở lại các link hỏng
              </button>
            </p>
          )}
          {data?.items.map((customer) => (
            <Link key={customer.id} className="tr" href={`/khach/${customer.id}`}>
              <CustomerSummary customer={customer} trailing={<Icon name="next" />} />
            </Link>
          ))}
          {data && data.items.length === 0 && !error && (
            <p className="pad mut" style={{ paddingTop: 20 }}>
              {search
                ? 'Không có khách nào khớp. Thử gõ ít chữ hơn, hoặc gõ số điện thoại.'
                : filter === 'all'
                  ? 'Chưa có khách nào. Nhập file khách từ KiotViet, hoặc thêm từng khách.'
                  : 'Không có khách nào trong mục này.'}
            </p>
          )}
          {hasMore && (
            <Button variant="text" onClick={more} disabled={loadingMore}>
              {loadingMore ? 'Đang tải' : 'Xem thêm'}
            </Button>
          )}
        </div>
      </div>
      <TabBar />
    </>
  );
}
