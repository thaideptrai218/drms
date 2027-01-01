import { Button } from './button';
import { Notice } from './notice';
import { ScreenHeader } from './screen-header';

interface LoadStateProps {
  title: string;
  back: string;
  error?: string;
  retry: () => void;
}

/** What a record screen shows until its record has arrived. */
export function LoadState({ title, back, error, retry }: LoadStateProps) {
  return (
    <>
      <ScreenHeader title={title} back={back} />
      <div className="scroll pad" aria-busy={!error} aria-live="polite">
        {error && <Notice icon="warn">{error}</Notice>}
      </div>
      {error && (
        <div className="dock">
          <Button onClick={retry}>Thử lại</Button>
        </div>
      )}
    </>
  );
}
