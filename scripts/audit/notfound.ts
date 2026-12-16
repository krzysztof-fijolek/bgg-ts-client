/* eslint-disable no-console */
/**
 * Not-found fixture recorder (`yarn audit:bgg --notfound`).
 *
 * Asks BGG once per single-entity endpoint for an id or name that does not
 * exist and writes the raw body, whatever its status, to
 * test/unit/__fixtures__/notfound/<endpoint>.xml. The tests in
 * test/unit/client/Cardinality.test.ts replay those bodies.
 */

import * as fs from 'fs';
import * as path from 'path';

import { TextFetcher } from '../../src/fetcher';
import type { FetchLike } from '../../src/fetcher';
import { BGG_API_BASE_URL } from '../../src/constants';

interface NotFoundSpec {
  name: string;
  params: Record<string, string | number>;
}

const MISSING_ID = 999999999;

export const NOT_FOUND_SPECS: NotFoundSpec[] = [
  { name: 'thing', params: { id: MISSING_ID } },
  { name: 'forumlist', params: { id: MISSING_ID, type: 'thing' } },
  { name: 'forum', params: { id: MISSING_ID } },
  { name: 'thread', params: { id: MISSING_ID } },
  { name: 'user', params: { name: 'bggtsclientnosuchuserzq9' } },
  { name: 'guild', params: { id: MISSING_ID } },
];

/** BGG asks for polite spacing between calls. */
const SPACING_MS = 1500;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function recordNotFound(apiKey: string, only: string[] | null): Promise<void> {
  const outDir = path.join(process.cwd(), 'test', 'unit', '__fixtures__', 'notfound');
  fs.mkdirSync(outDir, { recursive: true });

  // No BGG_COOKIE here: a logged-in session would bake private HTML into the
  // committed fixtures. Fixtures must be what an anonymous app token sees.
  // Capture status and body before TextFetcher sees them: a non-2xx body is
  // a fixture too, and TextFetcher keeps only a preview of it.
  const captured: { last?: { status: number; body: string } } = {};
  const capturingFetch: FetchLike = async (url, init) => {
    const res = await globalThis.fetch(url, init);
    const body = await res.text();
    captured.last = { status: res.status, body };
    return { status: res.status, ok: res.ok, headers: res.headers, text: async () => body };
  };
  const fetcher = new TextFetcher({ apiKey, fetch: capturingFetch });

  const specs = only ? NOT_FOUND_SPECS.filter((s) => only.includes(s.name)) : NOT_FOUND_SPECS;
  for (const [i, spec] of specs.entries()) {
    if (i > 0) await sleep(SPACING_MS);
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(spec.params)) qs.set(k, String(v));
    const url = `${BGG_API_BASE_URL}/${spec.name}?${qs.toString()}`;
    let outcome = 'ok';
    try {
      await fetcher.doFetch(url, { timeoutMs: 30000 });
    } catch (e: any) {
      outcome = `${e?.name ?? 'Error'}: ${e?.message ?? String(e)}`;
    }
    const last = captured.last;
    captured.last = undefined;
    if (last) {
      fs.writeFileSync(path.join(outDir, `${spec.name}.xml`), last.body);
      console.log(`${spec.name}: HTTP ${last.status}, ${last.body.length} chars (${outcome})`);
    } else {
      console.log(`${spec.name}: no response (${outcome})`);
    }
  }
}
