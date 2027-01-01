import { ApiError } from '../http/api-error.ts';

/**
 * Slows down password guessing. Counts per account, not per address: drivers share mobile
 * network addresses, and the address header can be forged by calling the API host directly.
 * Kept in memory because the API runs as a single process.
 */
export class AttemptLimiter {
  private readonly attempts = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Counts one attempt, before the password is checked so parallel guesses cannot slip through. */
  hit(key: string) {
    const now = this.now();
    if (this.attempts.size > 10_000) this.dropExpired(now);
    const entry = this.attempts.get(key);
    if (!entry || entry.resetAt <= now) {
      this.attempts.set(key, { count: 1, resetAt: now + this.windowMs });
      return;
    }
    if (entry.count >= this.max) {
      const minutes = Math.ceil((entry.resetAt - now) / 60_000);
      throw new ApiError('TOO_MANY_REQUESTS', `Thử sai quá nhiều lần. Chờ ${minutes} phút rồi thử lại.`);
    }
    entry.count += 1;
  }

  clear(key: string) {
    this.attempts.delete(key);
  }

  private dropExpired(now: number) {
    for (const [key, entry] of this.attempts) if (entry.resetAt <= now) this.attempts.delete(key);
  }
}
