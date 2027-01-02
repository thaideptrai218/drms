import type { InvoiceResult } from '@drms/shared';
import { Icon } from '@/components/ui/icon';
import { resultText } from '@/lib/format-result';

/** What happened at the door. The icon and the words say it too, for who cannot tell the colours apart. */
export function ResultLine({ result }: { result: Pick<InvoiceResult, 'outcome' | 'reason' | 'date'> }) {
  const done = result.outcome === 'delivered';
  return (
    <span className={`res s num ${done ? 'd' : 'w'}`}>
      <Icon name={done ? 'ok' : 'undo'} />
      {resultText(result)}
    </span>
  );
}
