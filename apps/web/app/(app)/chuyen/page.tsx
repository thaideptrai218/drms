import Link from 'next/link';
import { TabBar } from '@/components/tab-bar';
import { Icon } from '@/components/ui/icon';
import { ScreenHeader } from '@/components/ui/screen-header';

export default function TripsPage() {
  return (
    <>
      <ScreenHeader
        title="Chuyến giao hàng"
        action={
          <Link className="ib" href="/cai-dat" aria-label="Cài đặt" style={{ margin: '-6px -12px -6px 0' }}>
            <Icon name="gear" />
          </Link>
        }
      />
      <div className="scroll pad">
        <p className="mut">Chưa có chuyến nào. Phần tạo chuyến đang được làm.</p>
      </div>
      <TabBar />
    </>
  );
}
