/**
 * Internal: strips credentials from an error before it is wrapped and
 * surfaced. Native fetch rejects an invalid header value with a message that
 * quotes it verbatim, so a token or cookie could otherwise reach
 * `err.message`, `err.cause` and the logs.
 */

const MASK = '***';
/** Fragments shorter than this are too likely to match unrelated text. */
const MIN_FRAGMENT = 4;
const MAX_DEPTH = 5;

/**
 * Returns `err` unchanged when it exposes none of `secrets`. Otherwise
 * returns a copy (same `name` and `code`, redacted message and stack) so the
 * original, unredacted error is no longer reachable. Causes are handled the
 * same way, down the chain.
 */
export function redactError(err: unknown, secrets: ReadonlyArray<string | undefined>): unknown {
  const patterns = secretPatterns(secrets);
  return patterns.length === 0 ? err : redactValue(err, patterns, 0);
}

/** `text` with every occurrence of `secrets` masked. */
export function redactSecrets(text: string, secrets: ReadonlyArray<string | undefined>): string {
  const patterns = secretPatterns(secrets);
  return patterns.length === 0 ? text : redactText(text, patterns);
}

/**
 * The secrets a Cookie header carries: the whole value, plus each cookie's own
 * value, so an echo that reformats the header (one cookie per line, JSON) is
 * still covered. Values too short to be told from other text are left out.
 */
export function cookieSecrets(cookie: string | undefined): string[] {
  if (!cookie) return [];
  const values = cookie
    .split(';')
    .map((pair) => pair.slice(pair.indexOf('=') + 1).trim())
    .filter((value) => value.length >= MIN_FRAGMENT);
  return [cookie, ...values];
}

function redactValue(value: unknown, patterns: string[], depth: number): unknown {
  if (typeof value === 'string') return redactText(value, patterns);
  if (!(value instanceof Error) || depth > MAX_DEPTH) return value;

  const original = value as Error & { cause?: unknown; code?: unknown };
  const message = redactText(original.message, patterns);
  const cause = redactValue(original.cause, patterns, depth + 1);
  // Decided on the message alone: the stack repeats it, and its frames (file
  // paths) can contain a short secret by chance.
  if (message === original.message && cause === original.cause) {
    return value;
  }

  const copy = new Error(message) as Error & { cause?: unknown; code?: unknown };
  copy.name = original.name;
  copy.stack = original.stack === undefined ? undefined : redactText(original.stack, patterns);
  if (original.code !== undefined) copy.code = original.code;
  if (cause !== undefined) copy.cause = cause;
  return copy;
}

function redactText(text: string, patterns: string[]): string {
  let result = text;
  for (const pattern of patterns) {
    result = result.split(pattern).join(MASK);
  }
  return result;
}

/**
 * Each secret as sent, as JSON-escaped, and its runs between unsafe
 * characters, longest first, so a runtime that escapes or truncates the
 * quoted value is still covered.
 */
function secretPatterns(secrets: ReadonlyArray<string | undefined>): string[] {
  const patterns = new Set<string>();
  for (const secret of secrets) {
    if (!secret || secret.trim() === '') continue;
    // The whole secret is always masked, however short.
    patterns.add(secret);
    patterns.add(JSON.stringify(secret).slice(1, -1));
    for (const fragment of secret.split(/[^\t\x20-\x7E\x80-\xFF]+/)) {
      if (fragment.trim().length >= MIN_FRAGMENT) patterns.add(fragment);
    }
  }
  return [...patterns].sort((a, b) => b.length - a.length);
}
