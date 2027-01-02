'use client';

import { checkCoordinates, parseCoordinates } from '@drms/shared';
import { useState } from 'react';
import { PinPicker } from '@/components/map/pin-picker';
import { Icon } from '@/components/ui/icon';
import { currentPosition, POOR_ACCURACY_M } from '@/lib/current-position';
import { hasGoogleMaps } from '@/lib/google-maps';
import { Field, FieldError } from './field';

interface CoordinatesFieldProps {
  name: string;
  value: string;
  onValue: (value: string) => void;
  error?: string;
  readOnly?: boolean;
  /** Also takes a Google Maps link, which the server opens. */
  acceptLink?: boolean;
  /** Called with the text that came from the phone's own position. */
  onLocated?: (text: string) => void;
}

/** Warns about a pair that looks wrong and offers the fix, but never changes it by itself. */
export function CoordinatesField({ readOnly, acceptLink, onLocated, ...field }: CoordinatesFieldProps) {
  const [locating, setLocating] = useState(false);
  const [failure, setFailure] = useState('');
  const [picking, setPicking] = useState(false);
  /** Kept with its text, so the accuracy note goes away once the value is edited. */
  const [located, setLocated] = useState<{ text: string; accuracyM: number }>();

  async function locate() {
    setLocating(true);
    setFailure('');
    try {
      const position = await currentPosition();
      setLocated(position);
      field.onValue(position.text);
      onLocated?.(position.text);
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setLocating(false);
    }
  }

  const parsed = parseCoordinates(field.value);
  // Full precision: rounding here would move the pin.
  const swapped = parsed && `${parsed.lng}, ${parsed.lat}`;
  const problem = parsed && checkCoordinates(parsed);
  return (
    <div className="stack" style={{ gap: 10, padding: 0 }}>
      <Field
        {...field}
        label={acceptLink ? 'Link Google Maps hoặc tọa độ' : 'Tọa độ'}
        placeholder={acceptLink ? undefined : '20.8245, 105.3391'}
        autoComplete="off"
        hint={
          acceptLink
            ? 'Trong Google Maps: nhấn giữ đúng cửa hàng, chọn Chia sẻ, sao chép link rồi dán vào đây.'
            : 'Hoặc trong Google Maps: nhấn giữ đúng vị trí, chạm dãy số để chép rồi dán vào đây. Chưa biết thì để trống.'
        }
      />
      {!readOnly && (
        <button type="button" className="b alt" onClick={locate} disabled={locating}>
          <Icon name="pin" />
          {locating ? 'Đang lấy vị trí' : 'Lấy chỗ đang đứng'}
        </button>
      )}
      {!readOnly && hasGoogleMaps && (
        <button type="button" className="b alt" onClick={() => setPicking(true)}>
          <Icon name="tap" />
          Chọn trên bản đồ
        </button>
      )}
      {picking && (
        <PinPicker
          start={parsed && problem === 'ok' ? parsed : null}
          onClose={() => setPicking(false)}
          onPick={({ lat, lng }) => {
            field.onValue(`${lat}, ${lng}`);
            setPicking(false);
          }}
        />
      )}
      <div aria-live="polite">
        {failure && <FieldError>{failure}</FieldError>}
        {located && located.text === field.value && (
          <p className="s mut">
            Sai số khoảng {located.accuracyM} m.
            {located.accuracyM > POOR_ACCURACY_M && ' Hơi lệch: ra chỗ thoáng rồi lấy lại.'}
          </p>
        )}
        {parsed && problem === 'ok' && (
          <a className="lk" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${parsed.lat},${parsed.lng}`}>
            Xem lại trên Google Maps
          </a>
        )}
      </div>
      {swapped && problem === 'swapped' && (
        <div className="tip" role="status">
          <Icon name="warn" />
          <span>
            Hai số có vẻ bị đảo.
            {!readOnly && (
              <button type="button" className="lk" onClick={() => field.onValue(swapped)}>
                Đổi lại thành {swapped}
              </button>
            )}
          </span>
        </div>
      )}
      {problem === 'outside-vietnam' && (
        <div className="tip" role="status">
          <Icon name="warn" />
          <span>Vị trí này nằm ngoài Việt Nam. Kiểm tra lại.</span>
        </div>
      )}
    </div>
  );
}
