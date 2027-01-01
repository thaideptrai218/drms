import { Notice } from '@/components/ui/notice';

/** What did not get into the trip and why. Stays until somebody has read it. */
export function Refused({ texts, onSeen }: { texts: string[]; onSeen: () => void }) {
  return (
    <div role="alert">
      <Notice icon="warn">
        {texts.map((text, i) => (
          <span key={i} className="ln">
            {text}
          </span>
        ))}
        <button type="button" className="lk" onClick={onSeen}>
          Đã xem
        </button>
      </Notice>
    </div>
  );
}
