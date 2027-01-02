'use client';

import type { PhotoLink } from '@drms/shared';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { apiSend } from '@/lib/api-client';
import { compressPhoto } from '@/lib/compress-photo';

export interface PhotoToCopy extends PhotoLink {
  customerId: string;
}

const AT_ONCE = 3;
const PATIENCE_MS = 30_000;
const NAMES_SHOWN = 5;

/** Fetched by this device and made small here, so the server and the database only see small pictures. */
async function copyPhoto({ customerId, url }: PhotoToCopy, signal: AbortSignal) {
  const response = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(PATIENCE_MS)]),
  });
  if (!response.ok) throw new Error(`picture answered ${response.status}`);
  const photo = await compressPhoto(await response.blob());
  if (!signal.aborted) await apiSend('PUT', `/customers/${customerId}/photo?imported=true`, photo);
}

/** Copies pictures from KiotViet while the screen is open. Choosing the same file again carries on. */
export function CopyPhotos({ photos }: { photos: readonly PhotoToCopy[] }) {
  const [round, setRound] = useState(photos);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState<PhotoToCopy[]>([]);

  useEffect(() => {
    const abort = new AbortController();
    const queue = [...round];
    async function work() {
      for (let photo = queue.shift(); photo && !abort.signal.aborted; photo = queue.shift()) {
        const current = photo;
        const copied = await copyPhoto(current, abort.signal).then(() => true, () => false);
        if (abort.signal.aborted) return;
        setDone((n) => n + 1);
        if (!copied) setFailed((list) => [...list, current]);
      }
    }
    for (let i = 0; i < AT_ONCE; i += 1) void work();
    return () => abort.abort();
  }, [round]);

  function retry() {
    setRound(failed);
    setDone(0);
    setFailed([]);
  }

  const running = done < round.length;
  const names = failed.slice(0, NAMES_SHOWN).map(({ name }) => name).join(', ');
  const more = failed.length - NAMES_SHOWN;
  return (
    <div className={running || failed.length ? 'tip' : 'tip ok'} role="status">
      <Icon name={running ? 'wait' : failed.length ? 'warn' : 'ok'} />
      <span className="g">
        {running
          ? `Đang chép ảnh ${done}/${round.length}. Giữ màn hình này mở. Lỡ thoát thì chọn lại file này để chép tiếp.`
          : `Đã chép ${round.length - failed.length} ảnh từ KiotViet.`}
        {running && <progress className="bar" max={round.length} value={done} aria-label="Đang chép ảnh" />}
        {!running && failed.length > 0 && (
          <>
            {' '}
            {failed.length} ảnh chưa lấy được: {names}
            {more > 0 && ` và ${more} khách nữa`}.{' '}
            <button type="button" className="lk" onClick={retry}>
              Thử lại
            </button>
          </>
        )}
      </span>
    </div>
  );
}
