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
  const key = limiterKey(normalizedBaseUrl);
  let limiter = limiters.get(key);
  if (!limiter) {
    limiter = new IntervalLimiter({ minIntervalMs: DEFAULT_MIN_INTERVAL_MS });
    limiters.set(key, limiter);
  }
  return limiter;
}

/**
 * One key per host and path, however the URL is spelled: `new URL` lower-cases
 * the scheme and host and drops a default port, so `https://BoardGameGeek.com:443/xmlapi2`
 * shares the queue of `https://boardgamegeek.com/xmlapi2`. The path stays case-sensitive.
 */
function limiterKey(baseUrl: string): string {
  try {
    const url = new URL(baseUrl);
    return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return baseUrl;
  }
}
