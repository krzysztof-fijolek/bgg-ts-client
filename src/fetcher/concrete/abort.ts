/** Internal helpers for AbortSignal handling that work on Node 18 (no `AbortSignal.any`). */

/** The first of `signals` that has aborted, if any. */
export function firstAborted(signals: ReadonlyArray<AbortSignal | undefined>): AbortSignal | undefined {
  return signals.find((signal): signal is AbortSignal => !!signal && signal.aborted);
}

/** The value an aborted signal rejects with: its `reason`, or an `AbortError` when the runtime sets none. */
export function abortReason(signal: AbortSignal): unknown {
  const reason = (signal as { reason?: unknown }).reason;
  if (reason !== undefined) return reason;
  const error = new Error('This operation was aborted');
  error.name = 'AbortError';
  return error;
}
