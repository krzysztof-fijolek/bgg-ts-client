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

/**
 * One signal that aborts, with the same reason, as soon as any of `signals`
 * does (`AbortSignal.any` by hand, for Node 18). `dispose` detaches it from
 * its sources once the caller no longer needs it.
 */
export function linkSignals(signals: ReadonlyArray<AbortSignal | undefined>): { signal: AbortSignal | undefined; dispose(): void } {
  const sources = signals.filter((s): s is AbortSignal => !!s);
  if (sources.length <= 1) return { signal: sources[0], dispose: () => undefined };

  const controller = new AbortController();
  const aborted = firstAborted(sources);
  if (aborted) {
    controller.abort(abortReason(aborted));
    return { signal: controller.signal, dispose: () => undefined };
  }
  const cleanups = sources.map((source) => {
    const onAbort = () => controller.abort(abortReason(source));
    source.addEventListener('abort', onAbort, { once: true });
    return () => source.removeEventListener('abort', onAbort);
  });
  return { signal: controller.signal, dispose: () => cleanups.forEach((cleanup) => cleanup()) };
}
