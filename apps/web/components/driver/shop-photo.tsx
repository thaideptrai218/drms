'use client';

import { useEffect, useState } from 'react';
import { photoUrl } from '@/components/customers/customer-photo';
import { readPhoto } from '@/lib/offline/device';

/** The shop front from this phone, or from the server while it is not there yet. */
export function ShopPhoto({ userId, customerId, photo }: { userId: string; customerId: string; photo: string }) {
  const [source, setSource] = useState<string>();
  useEffect(() => {
    let made: string | undefined;
    let gone = false;
    readPhoto(userId, customerId, photo)
      .catch(() => undefined)
      .then((kept) => {
        if (gone) return;
        if (kept) made = URL.createObjectURL(new Blob([kept.bytes], { type: kept.type }));
        setSource(made ?? photoUrl(customerId, photo));
      });
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [userId, customerId, photo]);
  // eslint-disable-next-line @next/next/no-img-element
  return source ? <img src={source} alt="" /> : null;
}
