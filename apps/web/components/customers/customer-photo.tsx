'use client';

import { type ChangeEvent, type ReactNode, useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { compressPhoto } from '@/lib/compress-photo';

export const photoUrl = (customerId: string, photo: string) => `/api/customers/${customerId}/photo?v=${photo}`;

/** The shop front in a list, or a camera when nobody has taken it yet. */
export function CustomerPhoto({ customerId, photo }: { customerId: string; photo: string | null }) {
  return (
    <span className="ph">
      {photo ? (
        // Already small, and private to signed-in people, so the image optimizer has nothing to add.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl(customerId, photo)} alt="" width={64} height={64} loading="lazy" />
      ) : (
        <Icon name="cam" />
      )}
    </span>
  );
}

interface PhotoButtonProps {
  className: string;
  /** Gets the photo already made small. What it throws is shown by `onProblem`. */
  onPhoto: (photo: Blob) => Promise<void> | void;
  onProblem: (message: string) => void;
  children: (busy: boolean) => ReactNode;
}

/** Opens the camera or the photo library, whichever the person picks. */
export function PhotoButton({ className, onPhoto, onProblem, children }: PhotoButtonProps) {
  const [busy, setBusy] = useState(false);
  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setBusy(true);
    onProblem('');
    try {
      await onPhoto(await compressPhoto(file));
    } catch (error) {
      onProblem((error as Error).message);
    } finally {
      // Lets the same photo be chosen again after a failure.
      input.value = '';
      setBusy(false);
    }
  }
  return (
    <label className={className}>
      <input className="hide" type="file" accept="image/*" disabled={busy} onChange={choose} />
      {children(busy)}
    </label>
  );
}
