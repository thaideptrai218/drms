import { TabBar } from '@/components/tab-bar';
import { ScreenHeader } from '@/components/ui/screen-header';

export default function CustomersPage() {
  return (
    <>
      <ScreenHeader title="Sổ khách" />
      <div className="scroll pad">
        <p className="mut">Chưa có khách nào. Phần nhập từ KiotViet đang được làm.</p>
      </div>
      <TabBar />
    </>
  );
}
