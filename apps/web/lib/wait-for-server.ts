import { healthSchema } from '@drms/shared';

interface WaitOptions {
  signal: AbortSignal;
  /** Called once when the server is slow enough that the user needs an explanation. */
  onSlow: () => void;
  slowAfterMs?: number;
  giveUpAfterMs?: number;
  retryEveryMs?: number;
}

async function isHealthy(path: string, signal: AbortSignal) {
  try {
    const response = await fetch(path, { signal, cache: 'no-store' });
    return response.ok && healthSchema.safeParse(await response.json()).success;
  } catch {
    return false;
  }
}

/**
 * The free API host sleeps when idle and needs about a minute to start.
 * Resolves to true once `path` answers, or false after `giveUpAfterMs` or an abort.
 */
export async function waitForServer(path: string, options: WaitOptions) {
  const { signal, onSlow, slowAfterMs = 3_000, giveUpAfterMs = 100_000, retryEveryMs = 2_000 } = options;
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(giveUpAfterMs)]);
  const slow = setTimeout(onSlow, slowAfterMs);
  try {
    while (!deadline.aborted) {
      if (await isHealthy(path, deadline)) return true;
      await new Promise((resolve) => setTimeout(resolve, retryEveryMs));
    }
    return false;
  } finally {
    clearTimeout(slow);
  }
}
