import type { ReactNode } from 'react';
import { SessionProvider } from '@/lib/session';
import { ToastProvider } from '@/lib/toast';
import { TripMovesProvider } from '@/lib/use-trip-moves';

export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <TripMovesProvider>
        <ToastProvider>{children}</ToastProvider>
      </TripMovesProvider>
    </SessionProvider>
  );
}
