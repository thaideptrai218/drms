'use client';

import {
  type CatalogPoint,
  type Coordinates,
  coordinatesSchema,
  findByLink,
  findNear,
  type PointMatch,
  parseMapsUrl,
  readScannedCode,
  type ScanCatalog,
  type ScannedCode,
} from '@drms/shared';
import { useCallback, useRef, useState } from 'react';
import { apiCall, errorMessage } from '@/lib/api-client';

export type KnownCode = Extract<ScannedCode, { kind: 'link' | 'coordinates' }>;

export type ScanStep =
  | { kind: 'scanning'; hint?: 'payment' | 'other' }
  | { kind: 'opening' }
  | { kind: 'failed'; code: KnownCode; message: string }
  /** Several customers live here; the paper says which one it is. */
  | { kind: 'choose'; matches: PointMatch[] }
  | { kind: 'customer'; pointId: string }
  /** Nobody in the book lives here yet. */
  | { kind: 'unknown'; code: KnownCode; location: Coordinates };

/** The paper stays in front of the camera after it was handled. */
const SAME_CODE_MS = 3_000;
/** A frame may catch the payment code first while the right one is still coming into view. */
const PAYMENT_FRAMES = 4;

/** Turns what the camera sees into the next thing to show. */
export function useScan(catalog: ScanCatalog) {
  const [step, setStep] = useState<ScanStep>({ kind: 'scanning' });
  const handled = useRef({ text: '', seenAt: 0 });
  const odd = useRef(0);

  const identify = useCallback(
    async (code: KnownCode) => {
      const show = (matches: PointMatch[]) =>
        setStep(matches.length === 1 ? { kind: 'customer', pointId: matches[0]!.point.id } : { kind: 'choose', matches });
      // The very link saved with the customer: no network needed.
      const known = code.kind === 'link' ? findByLink(catalog, code.link) : [];
      if (known.length) return show(known);
      // A long link says where it leads, so only a short one has to be opened by the server.
      const link = code.kind === 'link' ? code.link : '';
      const stated = code.kind === 'link' ? parseMapsUrl(link) : code;
      try {
        setStep({ kind: 'opening' });
        const location =
          stated.kind === 'coordinates' ? stated.location : await apiCall('/scan/open-link', coordinatesSchema, { method: 'POST', body: { link } });
        const near = findNear(catalog, location);
        if (near.length) show(near);
        else setStep({ kind: 'unknown', code, location });
      } catch (error) {
        setStep({ kind: 'failed', code, message: errorMessage(error) });
      }
    },
    [catalog],
  );

  /** From a picture or pasted text: one try, so a wrong code is said at once. */
  const readTexts = useCallback(
    (texts: readonly string[]) => {
      const codes = texts.map(readScannedCode);
      const good = codes.find((code): code is KnownCode => code.kind === 'link' || code.kind === 'coordinates');
      if (good) void identify(good);
      else setStep({ kind: 'scanning', hint: codes.some(({ kind }) => kind === 'payment') ? 'payment' : 'other' });
      return Boolean(good);
    },
    [identify],
  );

  /** From the camera, many times a second. */
  const onFrame = (texts: string[]) => {
    const now = Date.now();
    const again = texts.includes(handled.current.text) && now - handled.current.seenAt < SAME_CODE_MS;
    if (texts.includes(handled.current.text)) handled.current.seenAt = now;
    if (step.kind !== 'scanning' || again) return;
    const good = texts.find((text) => ['link', 'coordinates'].includes(readScannedCode(text).kind));
    if (good) {
      handled.current = { text: good, seenAt: now };
      odd.current = 0;
      navigator.vibrate?.(60);
      readTexts([good]);
      return;
    }
    odd.current += 1;
    if (odd.current >= PAYMENT_FRAMES && !step.hint) readTexts(texts);
  };

  const scanNext = useCallback(() => {
    odd.current = 0;
    handled.current.seenAt = Date.now();
    setStep({ kind: 'scanning' });
  }, []);
  const showCustomer = useCallback((point: Pick<CatalogPoint, 'id'>) => setStep({ kind: 'customer', pointId: point.id }), []);
  return { step, onFrame, readTexts, identify, scanNext, showCustomer };
}
