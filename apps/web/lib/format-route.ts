/** 92,7 km, or "khoảng 90 km" for a guess, which must not look exact. */
export const formatKm = (km: number, guess = false) => (guess ? `khoảng ${Math.round(km)} km` : `${km.toFixed(1).replace('.', ',')} km`);

export function formatMinutes(minutes: number) {
  const whole = Math.round(minutes);
  return whole < 60 ? `${whole} phút` : `${Math.floor(whole / 60)} giờ ${String(whole % 60).padStart(2, '0')}`;
}

/** The time of day that many minutes from now, to five minutes: nobody can promise more. */
export function clockIn(minutes: number, now = Date.now()) {
  const at = new Date(Math.round((now + minutes * 60_000) / 300_000) * 300_000);
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

/** To the nearest thousand: the figures behind it are estimates too. */
export const formatVnd = (vnd: number) => `${(Math.round(vnd / 1_000) * 1_000).toLocaleString('vi-VN')} đ`;
