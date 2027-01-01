/** Above this the pin may land on the wrong house, so the person is asked to try again outdoors. */
export const POOR_ACCURACY_M = 50;
/** Above this it is a guess from the network, in another village for all we know, so it is not used. */
const USELESS_ACCURACY_M = 1_000;

/** How long to wait for any answer from GPS, then how long to let it improve. */
const PRECISE_MS = 15_000;
const SETTLE_MS = 6_000;

const DENIED = 1;

/** Where the permission is hidden differs per device, and "check your settings" helps nobody. */
function deniedMessage(agent: string) {
  if (/iPhone|iPad/.test(agent)) {
    return 'iPhone đang chặn vị trí. Mở Cài đặt, Quyền riêng tư & Bảo mật, Dịch vụ định vị: bật lên, rồi cho phép Trang web Safari. Sau đó tải lại trang này.';
  }
  if (/Android/.test(agent)) return 'Điện thoại đang chặn vị trí. Bấm biểu tượng cạnh địa chỉ trang, chọn Quyền, cho phép Vị trí rồi thử lại.';
  if (/Macintosh/.test(agent)) {
    return 'Máy đang chặn vị trí. Mở Cài đặt hệ thống, Quyền riêng tư & Bảo mật, Dịch vụ định vị: bật cho trình duyệt này. Sau đó tải lại trang và chọn Cho phép.';
  }
  return 'Máy đang chặn vị trí. Bấm biểu tượng cạnh địa chỉ trang, cho phép Vị trí. Vẫn không được thì bật Vị trí trong Cài đặt của Windows.';
}

const NOT_FOUND = 'Máy chưa xác định được vị trí. Bật định vị và Wi-Fi rồi thử lại, hoặc dán tọa độ từ Google Maps.';

/**
 * Follows the position for a few seconds and keeps the best reading. Safari often fails or is far
 * off at first, so one failure does not end it.
 */
const precisePosition = () =>
  new Promise<GeolocationPosition>((resolve, reject) => {
    let best: GeolocationPosition | undefined;
    let settling: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      navigator.geolocation.clearWatch(watch);
      clearTimeout(settling);
    };
    const finish = () => {
      stop();
      resolve(best!);
    };
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        if (!best || position.coords.accuracy < best.coords.accuracy) best = position;
        if (best.coords.accuracy <= POOR_ACCURACY_M) finish();
        else settling ??= setTimeout(finish, SETTLE_MS);
      },
      (error) => {
        if (best && error.code !== DENIED) return;
        stop();
        reject(error);
      },
      // maximumAge 0: an older position could be from another place.
      { enableHighAccuracy: true, timeout: PRECISE_MS, maximumAge: 0 },
    );
  });

/** Computers have no GPS and may only answer when asked for a rough position, from Wi-Fi. */
const roughPosition = () =>
  new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 }),
  );

/** Where the device is right now. A failure carries a message that can be shown as is. */
export async function currentPosition(): Promise<{ text: string; accuracyM: number }> {
  if (!navigator.geolocation) {
    throw new Error('Trình duyệt này không lấy được vị trí. Mở trang bằng Safari hoặc Chrome, hoặc dán tọa độ từ Google Maps.');
  }
  const { coords } = await precisePosition()
    .catch((error: GeolocationPositionError) => {
      if (error.code === DENIED) throw error;
      return roughPosition();
    })
    .catch((error: GeolocationPositionError) => {
      throw new Error(error.code === DENIED ? deniedMessage(navigator.userAgent) : NOT_FOUND);
    });
  if (coords.accuracy > USELESS_ACCURACY_M) {
    const km = Math.round(coords.accuracy / 1_000);
    throw new Error(
      `Máy chỉ đoán được vị trí, có thể lệch ${km} km nên không dùng. Trên điện thoại: bật Vị trí chính xác cho trình duyệt. Trên máy tính: dán tọa độ từ Google Maps.`,
    );
  }
  // Six decimals are about 10 cm, finer than any phone.
  return { text: `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`, accuracyM: Math.round(coords.accuracy) };
}
