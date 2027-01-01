/** Above this the pin may land on the wrong house, so the person is asked to try again outdoors. */
export const POOR_ACCURACY_M = 50;

const REASON: Record<number, string> = {
  1: 'Chưa được phép dùng vị trí. Mở cài đặt của trình duyệt, cho phép vị trí rồi thử lại.',
  2: 'Máy chưa xác định được vị trí. Bật định vị, ra chỗ thoáng rồi thử lại.',
  3: 'Lấy vị trí quá lâu. Ra chỗ thoáng rồi thử lại.',
};

/** Where the phone is right now. A failure carries a message that can be shown as is. */
export function currentPosition(): Promise<{ text: string; accuracyM: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Trình duyệt này không lấy được vị trí. Dán tọa độ từ Google Maps.'));
    navigator.geolocation.getCurrentPosition(
      // Six decimals are about 10 cm, finer than any phone.
      ({ coords }) =>
        resolve({ text: `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`, accuracyM: Math.round(coords.accuracy) }),
      (error) => reject(new Error(REASON[error.code] ?? REASON[2])),
      // maximumAge 0: an older position could be from another place.
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  });
}
