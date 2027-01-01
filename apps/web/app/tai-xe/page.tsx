import { DriverApp } from '@/components/driver/driver-app';
import { ToastProvider } from '@/lib/toast';

/** Outside the signed-in layout, which needs a network to open. */
export default function DriverPage() {
  return (
    <ToastProvider>
      <DriverApp />
    </ToastProvider>
  );
}
