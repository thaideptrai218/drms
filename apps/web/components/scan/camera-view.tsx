'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { cameraMessage, type Scanner, startScanner } from '@/lib/qr-scanner';

interface CameraViewProps {
  onCodes: (codes: string[]) => void;
  /** Buttons over the picture. */
  children: ReactNode;
}

/** The live picture of the back camera, its light, and what to do when it will not start. */
export function CameraView({ onCodes, children }: CameraViewProps) {
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef(onCodes);
  const [scanner, setScanner] = useState<Scanner>();
  const [light, setLight] = useState(false);
  const [problem, setProblem] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    latest.current = onCodes;
  });
  useEffect(() => {
    let gone = false;
    let running: Scanner | undefined;
    startScanner(video.current!, (codes) => latest.current(codes)).then(
      (started) => {
        running = started;
        if (gone) started.stop();
        else setScanner(started);
      },
      (error: unknown) => {
        if (!gone) setProblem(cameraMessage(error, navigator.userAgent));
      },
    );
    return () => {
      gone = true;
      running?.stop();
    };
  }, [attempt]);

  return (
    <div className="cam">
      <video ref={video} muted playsInline aria-label="Hình từ camera" />
      <div className="top">{children}</div>
      {problem ? (
        <div className="say" role="alert">
          <p>{problem}</p>
          <button
            type="button"
            className="b alt"
            style={{ marginTop: 16, color: 'var(--ink)' }}
            onClick={() => {
              setProblem('');
              setAttempt((n) => n + 1);
            }}
          >
            Thử lại
          </button>
        </div>
      ) : (
        <span className="aim" />
      )}
      {scanner?.setTorch && (
        <button
          type="button"
          className="tb"
          style={{ position: 'absolute', right: 12, bottom: 32, zIndex: 2 }}
          aria-pressed={light}
          onClick={() => scanner.setTorch!(!light).then(() => setLight(!light), () => undefined)}
        >
          <Icon name="light" />
          {light ? 'Tắt đèn' : 'Bật đèn'}
        </button>
      )}
    </div>
  );
}
