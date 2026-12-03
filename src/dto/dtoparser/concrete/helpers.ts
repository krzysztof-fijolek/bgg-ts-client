export function toArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

export function attr<T = string>(node: any, key: string, defaultValue?: T): T | undefined {
  if (node === null || node === undefined) return defaultValue;
  const v = node['@_' + key];
  return (v === undefined || v === '') ? defaultValue : (v as unknown as T);
}

/** Element text. An empty or blank element is undefined, never "" (contract §1.8.3). */
export function text(node: any): string | undefined {
  if (node === null || node === undefined) return undefined;
  let value: string | undefined;
  if (typeof node === 'string') value = node;
  else if (typeof node === 'number' || typeof node === 'boolean') value = String(node);
  else if (typeof node === 'object' && '#text' in node && node['#text'] !== undefined) value = String(node['#text']);
  return value === undefined || value.trim() === '' ? undefined : value;
}

/** Missing or blank. `Number(' ')` is 0, which must not stand in for an absent value. */
function isBlank(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

export function int(value: unknown, defaultValue?: number): number | undefined {
  if (isBlank(value)) return defaultValue;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return defaultValue;
  return Math.trunc(n);
}

export function num(value: unknown, defaultValue?: number): number | undefined {
  if (isBlank(value)) return defaultValue;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return defaultValue;
  return n;
}

export function bool(value: unknown): boolean | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  const s = String(value).toLowerCase();
  if (s === '1' || s === 'true' || s === 'yes') return true;
  if (s === '0' || s === 'false' || s === 'no') return false;
  return undefined;
}

const EPOCH_ZERO_SENTINELS = new Set(['0000-00-00', '1970-01-01', '1970-01-01T00:00:00Z']);

export function dateIso(value: unknown): Date | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const s = String(value);
  if (EPOCH_ZERO_SENTINELS.has(s)) return undefined;
  const ms = Date.parse(s);
  if (!Number.isFinite(ms)) return undefined;
  return new Date(ms);
}

export function dateBggLocal(value: unknown): Date | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const s = String(value).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(s);
  if (!m) return undefined;
  // BGG's "never" is `0000-00-00 00:00:00`; Date.UTC would turn it into 1899.
  if (+m[1] === 0 || +m[2] === 0 || +m[3] === 0) return undefined;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  return Number.isFinite(ms) ? new Date(ms) : undefined;
}

/** RFC-2822 timestamps; BGG's "never" sentinel (the Unix epoch, e.g. `Thu, 01 Jan 1970 00:00:00 +0000`) is undefined. */
export function dateRfc2822(value: unknown): Date | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const ms = Date.parse(String(value));
  return Number.isFinite(ms) && ms !== 0 ? new Date(ms) : undefined;
}

export function extras(
  node: any,
  knownAttrKeys: string[],
  knownChildKeys: string[],
): Record<string, unknown> {
  if (!node || typeof node !== 'object') return {};
  const knownAttrs = new Set(knownAttrKeys.map((k) => '@_' + k));
  const knownChildren = new Set(knownChildKeys);
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(node)) {
    if (k === '#text') continue;
    if (k.startsWith('@_')) {
      if (!knownAttrs.has(k)) out[k] = node[k];
    } else {
      if (!knownChildren.has(k)) out[k] = node[k];
    }
  }
  return out;
}
