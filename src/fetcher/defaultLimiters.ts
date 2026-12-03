import { IntervalLimiter, DEFAULT_MIN_INTERVAL_MS } from './concrete/IntervalLimiter';
import type { Limiter } from './concrete/IntervalLimiter';

/**
 * Process-wide, so that the ESM and CJS copies of the package (and every
 * `Create()` call) share one queue per host.
 */
const LIMITERS = Symbol.for('bgg-ts-client.limiters');

/** The shared default limiter (500 ms) for a normalized `baseUrl`, created on first use. Internal. */
export function getDefaultLimiter(normalizedBaseUrl: string): Limiter {
  const store = globalThis as typeof globalThis & { [LIMITERS]?: Map<string, Limiter> };
  let limiters = store[LIMITERS];
  if (!(limiters instanceof Map)) {
    limiters = new Map<string, Limiter>();
    store[LIMITERS] = limiters;
  }
  let limiter = limiters.get(normalizedBaseUrl);
  if (!limiter) {
    limiter = new IntervalLimiter({ minIntervalMs: DEFAULT_MIN_INTERVAL_MS });
    limiters.set(normalizedBaseUrl, limiter);
  }
  return limiter;
}
