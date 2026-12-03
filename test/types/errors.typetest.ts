// Error classes and user subclasses narrow correctly with `instanceof`.
//
// TypeScript 5.3+ narrows `x instanceof C` through `C[Symbol.hasInstance]` when
// that method is a type predicate. A subclass inherits the static, so a
// predicate `v is BggApiError` would narrow `x instanceof MyErr` to
// BggApiError and hide MyErr's own members. The statics therefore return a
// plain `boolean`, and TypeScript falls back to the instance type. The repo
// compiles with 4.9, so the predicate check below is what guards this here.
import {
  BggClientError, BggValidationError, BggAbortError, BggApiError, BggAuthError, BggBlockedError,
  BggRateLimitError, BggQueuedError, BggTimeoutError, BggParseError, BggRequestTimeoutError, BggNetworkError,
} from '../../src';

/** true when F is a plain boolean check, false when it is a type predicate (`v is X`). */
type IsPlainCheck<F> = ((v: unknown) => boolean) extends F ? true : false;
type HasInstance<C> = C extends { [Symbol.hasInstance](v: unknown): unknown } ? C[typeof Symbol.hasInstance] : never;

const check = <C>(_c: C, _ok: IsPlainCheck<HasInstance<C>>): void => undefined;
check(BggClientError, true);
check(BggValidationError, true);
check(BggAbortError, true);
check(BggApiError, true);
check(BggAuthError, true);
check(BggBlockedError, true);
check(BggRateLimitError, true);
check(BggQueuedError, true);
check(BggTimeoutError, true);
check(BggParseError, true);
check(BggRequestTimeoutError, true);
check(BggNetworkError, true);

class MyApiError extends BggApiError {
  readonly extra = 42;
}
class MyClientError extends BggClientError {
  readonly tag = 'x';
}

declare const e: unknown;
if (e instanceof MyApiError) {
  const n: number = e.extra;
  const s: number = e.statusCode;
  void [n, s];
}
if (e instanceof MyClientError) {
  const t: string = e.tag;
  void t;
}
if (e instanceof BggAuthError) {
  const r: 'missing-token' | 'rejected' = e.reason;
  void r;
}
if (BggClientError.is(e)) {
  const k: string = e.kind;
  void k;
}
