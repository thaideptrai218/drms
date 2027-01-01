import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';

/** Served by us: the default is a public CDN, which would see who scans and when. */
const WASM_URL = new URL('zxing-wasm/reader/zxing_reader.wasm', import.meta.url).href;

/** Small codes printed next to each other need detail; more than this only makes phones slow. */
const MAX_SIDE = 1_280;
const PAUSE_MS = 120;

let prepared = false;
function prepare() {
  if (!prepared) prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? WASM_URL : prefix + path) } });
  prepared = true;
}

async function readAll(image: Blob | ImageData) {
  prepare();
  const found = await readBarcodes(image, { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 4 });
  return found.filter(({ isValid, text }) => isValid && text).map(({ text }) => text);
}

/** Every code in a picture. */
export const readPicture = (file: Blob) => readAll(file);

export interface Scanner {
  stop: () => void;
  /** Missing when this camera has no light the page may use, as on iPhones. */
  setTorch?: (on: boolean) => Promise<void>;
}

/** Starts the back camera and reports the codes of every picture that has one. */
export async function startScanner(video: HTMLVideoElement, onCodes: (codes: string[]) => void): Promise<Scanner> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
  prepare();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1_920 }, height: { ideal: 1_080 } },
  });
  const [track] = stream.getVideoTracks();
  let stopped = false;
  const stop = () => {
    stopped = true;
    for (const each of stream.getTracks()) each.stop();
    video.srcObject = null;
  };
  try {
    video.srcObject = stream;
    await video.play();
  } catch (error) {
    stop();
    throw error;
  }

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  void (async () => {
    while (!stopped) {
      if (video.readyState >= video.HAVE_CURRENT_DATA && !document.hidden) {
        const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const codes = await readAll(context.getImageData(0, 0, canvas.width, canvas.height)).catch(() => []);
        if (codes.length && !stopped) onCodes(codes);
      }
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
  })();

  const abilities = track?.getCapabilities?.() as { torch?: boolean } | undefined;
  return {
    stop,
    ...(abilities?.torch && { setTorch: (on: boolean) => track!.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }) }),
  };
}

/** What to do when the camera does not start, in words for this device. */
export function cameraMessage(error: unknown, agent: string) {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') {
    if (/iPhone|iPad/.test(agent)) return 'iPhone đang chặn camera. Mở Cài đặt, Ứng dụng, Safari, Camera: chọn Cho phép. Rồi tải lại trang.';
    if (/Android/.test(agent)) return 'Điện thoại đang chặn camera. Bấm biểu tượng cạnh địa chỉ trang, chọn Quyền, cho phép Camera rồi thử lại.';
    return 'Máy đang chặn camera. Bấm biểu tượng cạnh địa chỉ trang, cho phép Camera rồi thử lại.';
  }
  if (name === 'NotReadableError') return 'Camera đang được ứng dụng khác dùng. Đóng ứng dụng đó rồi thử lại.';
  return 'Máy này không mở được camera. Chụp ảnh tờ hóa đơn rồi chọn ảnh, hoặc chọn hóa đơn theo mã.';
}
