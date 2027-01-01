import { TabBar } from '@/components/tab-bar';
import { ScreenHeader } from '@/components/ui/screen-header';

export default function InvoicesPage() {
  return (
    <>
      <ScreenHeader title="Hóa đơn" />
      <div className="scroll pad">
        <p className="mut">Chưa có hóa đơn nào. Phần nhập từ KiotViet đang được làm.</p>
      </div>
      <TabBar />
    </>
  );
}
