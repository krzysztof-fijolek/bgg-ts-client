import { BggValidationError } from '../../errors';
import { abortReason } from './abort';

export interface ThrottleOptions {
  /** Minimum gap between request starts. Default 500. */
  minIntervalMs?: number;
}

export interface Limiter {
  /**
   * Resolves when a request may start. Rejects with the signal's reason if the signal aborts while waiting.
   * It may resolve to a release function; the client calls that once the attempt settles.
   */
  acquire(signal?: AbortSignal): Promise<void | (() => void)>;
  /** Called after a 429/503 with the wait time, so that queued requests back off too. */
  pause?(ms: number): void;
}

export const DEFAULT_MIN_INTERVAL_MS = 500;

interface Waiter {
  resolve(): void;
  dispose(): void;
}

/**
 * A FIFO queue that lets one request start every `minIntervalMs`.
 * Not designed for subclassing.
 */
export class IntervalLimiter implements Limiter {
  private readonly minIntervalMs: number;
  private readonly queue: Waiter[] = [];
  /** The earliest time (ms since epoch) the next request may start. */
  private nextSlot = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(options: ThrottleOptions = {}) {
    const ms = options.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS;
    if (!isNonNegativeFinite(ms)) {
      throw new BggValidationError('client', 'minIntervalMs must be a non-negative number');
    }
    this.minIntervalMs = ms;
  }

  acquire(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.reject(abortReason(signal));
    return new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        const index = this.queue.indexOf(waiter);
        if (index !== -1) this.queue.splice(index, 1);
        if (this.queue.length === 0) this.clearTimer();
        reject(abortReason(signal as AbortSignal));
      };
      const waiter: Waiter = {
        resolve,
        dispose: () => signal?.removeEventListener('abort', onAbort),
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      this.queue.push(waiter);
      this.pump();
    });
  }

  /** Pushes the next start to at least `now + ms`, for queued requests too. */
  pause(ms: number): void {
    if (!isNonNegativeFinite(ms)) return;
    this.nextSlot = Math.max(this.nextSlot, Date.now() + ms);
    // A timer armed for the old slot would fire too early.
    this.clearTimer();
    this.pump();
  }

  /** Starts every waiter whose slot has come, then arms one timer for the next. */
  private pump(): void {
    if (this.timer !== undefined) return;
    while (this.queue.length > 0) {
      const now = Date.now();
      if (now < this.nextSlot) {
        this.timer = setTimeout(() => {
          this.timer = undefined;
          this.pump();
        }, this.nextSlot - now);
        return;
      }
      const waiter = this.queue.shift() as Waiter;
      waiter.dispose();
      this.nextSlot = now + this.minIntervalMs;
      waiter.resolve();
    }
  }

  private clearTimer(): void {
    if (this.timer === undefined) return;
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}

export function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
