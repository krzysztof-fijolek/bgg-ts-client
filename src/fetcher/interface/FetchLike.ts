/**
 * The part of a fetch `Response` the client reads. Native `fetch` (Node >= 18,
 * browsers, Deno, Bun, Workers), undici and node-fetch v3 all satisfy it.
 * Members added later will be optional, with a fallback when missing.
 */
export interface FetchResponseLike {
  status: number;
  ok: boolean;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}

/** The `fetch` signature the client calls. Pass one as `BggClientOptions.fetch`. */
export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; signal?: AbortSignal },
) => Promise<FetchResponseLike>;
