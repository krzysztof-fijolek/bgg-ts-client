// Every TypeScript snippet in README.md, compiled by `yarn typecheck`
// (tsconfig.typetest.json maps 'bgg-ts-client' to src/index.ts). Never run.
//
// - Each README block lives in its own function (or `{ }` block), in README
//   order, so its names cannot clash; the imports are collected here, and a
//   README `export const` is a plain `const` inside its function.
// - Names a snippet uses without declaring (`apiKey`, `ids`, `err`, ...) are
//   declared just below.
// - "0.x" lines in the upgrade guides show code that no longer compiles on
//   purpose. Where it is not an import, it is kept here under
//   `@ts-expect-error`, which proves the break; 0.x imports and 0.x-only
//   packages are left out.
// - Third-party packages (unstorage, express) are typed by externals.d.ts.
// - Plain JavaScript and shell blocks (the webpack rule, npm commands) are
//   not TypeScript and are not checked.

import express from 'express';
import { createStorage } from 'unstorage';
import redisDriver from 'unstorage/drivers/redis';
import BggClientDefault, { BggClient, BggClientError, BggAuthError, BggQueuedError, BggTimeoutError, IntervalLimiter, MemoryCache } from 'bgg-ts-client';
import type { BggThingDto, IThingRequest, FetchLike, RetryOptions, Limiter, BggPlayDto, ProgressResponseDto } from 'bgg-ts-client';

declare const apiKey: string;
declare const userToken: string;
declare const ids: number[];
declare const err: unknown;
declare const bgg: BggClient;
declare const game: BggThingDto | undefined;
declare const play: BggPlayDto;
declare const onPage: (progress: ProgressResponseDto<BggThingDto[]>) => void;
declare function decode(text: string | undefined): string;

// The default export is the same class.
export const sameClass: typeof BggClient = BggClientDefault;

// ## Authentication
export function authentication() {
  const bgg = BggClient.Create({ apiKey: process.env.BGG_API_KEY });
  return bgg;
}

export async function authenticationPerCallKey() {
  const collection = await bgg.collection.query({ username: 'Aldie' }, { apiKey: userToken });
  return collection;
}

// ## Install and requirements: import lines
export type InstallImports = [BggClient, BggClientError, BggThingDto, IThingRequest];

// ## Quick start: on a server
export async function quickStartServer() {
  const bgg = BggClient.Create({ apiKey: process.env.BGG_API_KEY });

  const game = await bgg.thing.query({ id: 174430, stats: 1 });
  if (game) {
    console.log(game.names.find((n) => n.type === 'primary')?.value); // "Gloomhaven"
    console.log(game.statistics?.averageweight);
  }
}

// ## Quick start: in a browser
export async function quickStartBrowser() {
  // No apiKey: the proxy adds the token on the server.
  const bgg = BggClient.Create({ baseUrl: 'https://bgg-proxy.example.workers.dev' });

  const hot = await bgg.hot.query({ type: 'boardgame' });
  return hot;
}

// ## Endpoints
export async function endpointThing() {
  const game = await bgg.thing.query({ id: 174430, stats: 1, versions: 1 });
  game?.statistics?.average;       // rating
  game?.statistics?.averageweight; // complexity
  game?.versions?.length;

  const games = await bgg.thing.query({ id: [174430, 13, 999999999] });
  // BggThingDto[] in request order; the unknown id is left out
  const typed: BggThingDto[] = games;
  return typed;
}

export async function endpointFamily() {
  const family = await bgg.family.query({ id: 8374 });
  console.log(family?.name.value, family?.links.length);
}

export async function endpointForumlist() {
  const list = await bgg.forumlist.query({ id: 174430, type: 'thing' });
  for (const forum of list?.forums ?? []) {
    console.log(forum.title, forum.numthreads);
  }
}

export async function endpointForum() {
  const forum = await bgg.forum.query({ id: 19, page: 1 });
  console.log(forum?.threads.map((t) => t.subject));
}

export async function endpointThread() {
  const thread = await bgg.thread.query({ id: 1082079, count: 15 });
  console.log(thread?.articles[0]?.body);
}

export async function endpointUser() {
  const user = await bgg.user.query({ name: 'Aldie', buddies: 1, top: 1 });
  console.log(user?.yearregistered, user?.buddies?.length); // buddies is undefined unless requested
}

export async function endpointGuild() {
  const guild = await bgg.guild.query({ id: 1303, members: 1, sort: 'date' });
  console.log(guild?.name, guild?.members?.count); // members is undefined unless requested
}

export async function endpointPlays() {
  const page = await bgg.plays.query({ username: 'Aldie' });
  console.log(page.total);
  for (const play of page.plays) {
    console.log(play.date, play.item.name, play.players.length);
  }
}

export async function endpointCollection() {
  const collection = await bgg.collection.query({ username: 'Aldie', own: 1, stats: 1 });
  for (const item of collection.items) {
    console.log(item.name, item.status.own, item.stats?.rating.average);
  }
}

export async function endpointSearch() {
  const results = await bgg.search.query({ query: 'gloomhaven', type: 'boardgame', exact: 1 });
  console.log(results.total, results.items.map((i) => `${i.name.value} (${i.yearpublished})`));
}

export async function endpointHot() {
  const hot = await bgg.hot.query({ type: 'boardgame' });
  console.log(hot.slice(0, 10).map((h) => `${h.rank}. ${h.name}`));
}

// ## Creating a client
export function creatingAClient() {
  const bgg = BggClient.Create({ apiKey: process.env.BGG_API_KEY, cache: {} });
  return bgg;
}

// ## Browser and proxy
export function browserClient() {
  const bgg = BggClient.Create({ baseUrl: 'https://bgg-proxy.example.workers.dev' });
  return bgg;
}

// ### Cloudflare Worker proxy (the README block, verbatim)
interface Env {
  BGG_API_KEY: string; // a secret: `wrangler secret put BGG_API_KEY`
  RATE_LIMITER: { limit(options: { key: string }): Promise<{ success: boolean }> }; // a rate-limit binding
}

const BGG = 'https://boardgamegeek.com/xmlapi2';
const ALLOWED_ORIGINS = new Set(['https://your-app.example.com']);
const ENDPOINTS = new Set(['thing', 'family', 'forumlist', 'forum', 'thread', 'user', 'guild', 'plays', 'collection', 'search', 'hot']);

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Only your own pages may use this proxy.
    const origin = request.headers.get('Origin') ?? '';
    if (!ALLOWED_ORIGINS.has(origin)) return new Response('Forbidden', { status: 403 });
    const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Expose-Headers': 'Retry-After', Vary: 'Origin' };
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors });

    // Per-client rate limit, so nobody can spend your token.
    const { success } = await env.RATE_LIMITER.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' });
    if (!success) return new Response('Too many requests', { status: 429, headers: { ...cors, 'Retry-After': '60' } });

    const url = new URL(request.url);
    const endpoint = url.pathname.replace(/^\/+|\/+$/g, '');
    if (!ENDPOINTS.has(endpoint)) return new Response('Not found', { status: 404, headers: cors });

    // The token is added here, on the server. It never reaches the browser.
    const upstream = await fetch(`${BGG}/${endpoint}${url.search}`, {
      headers: { Authorization: `Bearer ${env.BGG_API_KEY}` },
    });
    const headers = new Headers(cors);
    headers.set('Content-Type', upstream.headers.get('Content-Type') ?? 'text/xml');
    const retryAfter = upstream.headers.get('Retry-After');
    if (retryAfter) headers.set('Retry-After', retryAfter);
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};

// ### Express proxy (the README block, in its own scope; the import is above)
{
  const BGG = 'https://boardgamegeek.com/xmlapi2';
  const ALLOWED_ORIGINS = new Set(['https://your-app.example.com']);
  const ENDPOINTS = new Set(['thing', 'family', 'forumlist', 'forum', 'thread', 'user', 'guild', 'plays', 'collection', 'search', 'hot']);
  const WINDOW_MS = 60_000;
  const MAX_PER_WINDOW = 60;
  const hits = new Map<string, { count: number; resetAt: number }>();

  const app = express();

  app.get('/bgg/:endpoint', async (req, res) => {
    // Only your own pages may use this proxy.
    const origin = req.get('Origin') ?? '';
    if (!ALLOWED_ORIGINS.has(origin)) return res.sendStatus(403);
    res.set({ 'Access-Control-Allow-Origin': origin, 'Access-Control-Expose-Headers': 'Retry-After', Vary: 'Origin' });

    // Per-client rate limit (use a shared store such as Redis when you run several instances).
    const now = Date.now();
    const key = req.ip ?? 'unknown';
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
    else if (++entry.count > MAX_PER_WINDOW) return res.set('Retry-After', '60').sendStatus(429);

    if (!ENDPOINTS.has(req.params.endpoint)) return res.sendStatus(404);

    // The token is added here, on the server. It never reaches the browser.
    const search = new URL(req.originalUrl, 'http://localhost').search;
    try {
      const upstream = await fetch(`${BGG}/${req.params.endpoint}${search}`, {
        headers: { Authorization: `Bearer ${process.env.BGG_API_KEY}` },
      });
      const retryAfter = upstream.headers.get('Retry-After');
      if (retryAfter) res.set('Retry-After', retryAfter);
      return res.status(upstream.status).type(upstream.headers.get('Content-Type') ?? 'text/xml').send(await upstream.text());
    } catch {
      // BGG unreachable. Express 4 does not catch a rejected async handler, so answer here.
      return res.sendStatus(502);
    }
  });

  app.listen(3000); // browser client: baseUrl: 'https://your-server.example.com/bgg'
}

// ## Upgrading to 1.0
export function restore0xBehaviour() {
  const bgg = BggClient.Create({
    apiKey: process.env.BGG_API_KEY,
    throttle: false,
    timeoutMs: 0,
    parse: { decodeHtmlEntities: false },
    userAgent: false,
  });
  return bgg;
}

// ### Node ≥ 18 and native fetch
export function upgradeFetch() {
  const bgg = BggClient.Create({ apiKey, fetch: (url, init) => globalThis.fetch(url, init) });
  return bgg;
}

// ### Removed root exports (1.0 part; the 0.x import no longer resolves)
export function upgradeRemovedExports() {
  const retry: RetryOptions = { rateLimited: { maxAttempts: 8 } };
  const fetchLike: FetchLike | undefined = undefined;
  const request: IThingRequest | undefined = undefined;
  return [retry, fetchLike, request];
}

// ### Create no longer returns a shared singleton
export function upgradeCreate() {
  BggClient.Create({ apiKey }) === BggClient.Create({ apiKey });
}

// ### Single-entity endpoints return one object
export async function upgradeSingleEntityBefore() {
  // @ts-expect-error 0.x: thing.query no longer resolves to an array for one id
  const [game] = await bgg.thing.query({ id: 174430 });
  return game;
}
export async function upgradeSingleEntityAfter() {
  const game = await bgg.thing.query({ id: 174430 });         // BggThingDto | undefined
  const games = await bgg.thing.query({ id: [174430, 13] });  // BggThingDto[]
  const user = await bgg.user.query({ name: 'Aldie' });       // BggUserDto | undefined
  return [game, games, user];
}

// ### client.play → client.plays
export async function upgradePlays() {
  await bgg.play.query({ username: 'Aldie' });  // 0.x (still works, deprecated)
  await bgg.plays.query({ username: 'Aldie' }); // 1.0
}

// ### New queryWithProgress signature
export async function upgradeProgressBefore() {
  // @ts-expect-error 0.x: the progressHandler property is gone
  bgg.thing.progressHandler = (p: ProgressResponseDto<BggThingDto[]>) => console.log(p.current, p.total);
  await bgg.thing.queryWithProgress({ id: ids }, { limit: 20 });
}
export async function upgradeProgressAfter() {
  await bgg.thing.queryWithProgress({ id: ids }, {}, (p) => console.log(p.current, p.total));
}

// ### queryWithProgress rejects with BggClientError
export async function upgradeProgressErrors() {
  try {
    await bgg.thing.queryWithProgress({ id: ids });
  } catch (err) {
    // 0.x: err was the bare BggApiError. 1.0: the envelope, with the HTTP error on err.cause.
    if (BggClientError.is(err) && err.kind === 'rate-limited') console.warn('slow down');
  }
}

// ### An invalid baseUrl throws at construction
export function upgradeBaseUrl() {
  BggClient.Create({ baseUrl: 'localhost:3000/bgg' });                // no scheme
  BggClient.Create({ baseUrl: 'https://proxy.example.com/bgg?k=1' }); // query string
}

// ### HTML or text replies reject with kind 'non-xml'
export function upgradeNonXml() {
  if (BggClientError.is(err) && err.kind === 'non-xml') {
    // A Cloudflare challenge, a maintenance page, or a misconfigured proxy.
  }
}

// ### Text decoding is on by default
export function upgradeDecoding(game: BggThingDto) {
  const description = decode(game.description);
  BggClient.Create({ apiKey, parse: { decodeHtmlEntities: false } });
  return description;
}

// ### Throttling is on by default
export function upgradeThrottle() {
  BggClient.Create({ apiKey, throttle: false });                   // 0.x: no throttle
  BggClient.Create({ apiKey, throttle: { minIntervalMs: 2000 } }); // slower, private to this client
}

// ### A 30 s timeout per attempt
export async function upgradeTimeout() {
  BggClient.Create({ apiKey, timeoutMs: 0 });                                // 0.x: no timeout
  await bgg.collection.query({ username: 'Aldie' }, { timeoutMs: 120_000 }); // longer, for one call
}

// ### /thing is chunked at 20 ids
export async function upgradeChunking() {
  const games = await bgg.thing.query({ id: ids });                     // 100 ids → 5 requests
  await bgg.thing.queryWithProgress({ id: ids }, { limit: 50 }, onPage); // limit is capped at 20
  return games;
}

// ### Invalid requests reject before any HTTP call
export async function upgradeValidation() {
  await bgg.thing.query({ id: [] });
  await bgg.plays.query({});
}

// ### Auth errors
export function upgradeAuth() {
  if (BggClientError.is(err) && err.cause instanceof BggAuthError && err.cause.reason === 'missing-token') {
    console.error('Set apiKey: https://boardgamegeek.com/applications');
  }
}

// ### Network failures are BggNetworkError
export function upgradeNetwork() {
  if (BggClientError.is(err) && err.kind === 'network') console.warn(err.cause?.message);
}

// ### BggTimeoutError is now BggQueuedError
export function upgradeQueued(err: BggClientError) {
  if (err.cause?.name === 'BggTimeoutError') { /* no longer matches */ }
  if (err.cause instanceof BggQueuedError) { /* or: err.kind === 'queued-timeout' */ }
  // The deprecated alias is the same class.
  if (err.cause instanceof BggTimeoutError) { /* still works */ }
}

// ### A long Retry-After rejects at once
export function upgradeRetryAfter() {
  BggClient.Create({ apiKey, retry: { maxRetryAfterMs: 300_000 } }); // wait up to 5 minutes instead
}

// ### A User-Agent header is sent from servers
export function upgradeUserAgent() {
  BggClient.Create({ apiKey, userAgent: 'my-app/2.1 (+https://my-app.example.com)' });
  BggClient.Create({ apiKey, userAgent: false }); // 0.x: none
}

// ### Query values are URL-encoded
export async function upgradeEncoding() {
  await bgg.search.query({ query: encodeURIComponent('Ticket to Ride: Europe') });
  await bgg.search.query({ query: 'Ticket to Ride: Europe' });
}

// ### Request type fixes
export async function upgradeRequestTypes() {
  await bgg.collection.query({ username: 'Aldie', id: [13, 822] });
  await bgg.search.query({ query: 'catan', exact: 1 });
  await bgg.plays.query({ username: 'Aldie', subtype: 'boardgame' });
  // @ts-expect-error 0.x: search requests have no id
  await bgg.search.query({ query: 'catan', id: 13 });
  // @ts-expect-error 0.x: collection requires a username
  await bgg.collection.query({ id: 13 });
  // @ts-expect-error 0.x: PlaysSubtype accepted any string
  await bgg.plays.query({ username: 'Aldie', subtype: 'boardgames' });
}

// ### DTO output fixes
export async function upgradeDtoFixes() {
  const guild = await bgg.guild.query({ id: 1303 });
  guild?.members; // undefined
  const unmodelledPolls = game?.extras['poll'];
  return unmodelledPolls;
}

// ## Migrating from 0.2.x / boardgamegeekclient
export async function migrateCollection() {
  const collection = await bgg.collection.query({ username: 'Aldie' });
  collection.items.length;
  // @ts-expect-error 0.2.x: collection resolved to an array of wrappers
  const [first] = await bgg.collection.query({ username: 'Aldie' });
  return first;
}

export function migrateStatistics(game: BggThingDto | undefined) {
  // @ts-expect-error 0.2.x: statistics had a `ratings` layer
  game.statistics.ratings.averageweight; // 0.2.x
  game?.statistics?.averageweight;       // 1.0
}

export function migratePolls() {
  const poll = game?.polls.find((p) => p.name === 'suggested_numplayers');
  if (poll?.name === 'suggested_numplayers') poll.results.map((r) => r.numplayers);
}

export function migrateSyntaxError() {
  if (BggClientError.is(err) && (err.kind === 'non-xml' || err.kind === 'parse')) console.warn(err.message);
}

// ## Errors
export async function errorsSwitch() {
  try {
    const collection = await bgg.collection.query({ username: 'Aldie' });
    console.log(collection.items.length);
  } catch (err) {
    if (!BggClientError.is(err)) throw err; // not from the client
    switch (err.kind) {
      case 'auth':
        console.error('Check the BGG application token');
        break;
      case 'bgg-error':
        console.error('BGG says:', err.cause?.message);
        break;
      case 'aborted':
        break;
      default:
        // Includes kinds added in later 1.x releases.
        if (err.retriable) console.warn(`Try again later (${err.kind})`);
        else throw err;
    }
  }
}

// ## Throttling, retries and rate limits
export function throttleOptions() {
  BggClient.Create({ apiKey, throttle: false });                    // no throttle
  BggClient.Create({ apiKey, throttle: { minIntervalMs: 1000 } });  // a private queue, 1 s apart

  // One queue shared by clients of different hosts (say, BGG and your proxy):
  const limiter = new IntervalLimiter({ minIntervalMs: 1000 });
  const direct = BggClient.Create({ apiKey, throttle: limiter });
  const proxied = BggClient.Create({ baseUrl: 'https://bgg-proxy.example.com', throttle: limiter });
  return [direct, proxied];
}

export function customLimiter() {
  /** At most `max` requests in flight. */
  class ConcurrencyLimiter implements Limiter {
    private active = 0;
    private readonly waiting: Array<() => void> = [];

    constructor(private readonly max: number) {}

    async acquire(signal?: AbortSignal): Promise<() => void> {
      if (signal?.aborted) throw signal.reason;
      if (this.active < this.max) this.active++;
      else {
        await new Promise<void>((resolve, reject) => {
          const start = () => { signal?.removeEventListener('abort', onAbort); resolve(); };
          const onAbort = () => { this.waiting.splice(this.waiting.indexOf(start), 1); reject(signal?.reason); };
          signal?.addEventListener('abort', onAbort, { once: true });
          this.waiting.push(start);
        });
      }
      let released = false;
      return () => {
        if (released) return;
        released = true;
        const next = this.waiting.shift();
        if (next) next(); // hand the slot over
        else this.active--;
      };
    }
  }

  const bgg = BggClient.Create({ apiKey, throttle: new ConcurrencyLimiter(2) });
  return bgg;
}

export function retryOptions() {
  const bgg = BggClient.Create({
    apiKey,
    retry: {
      rateLimited: { maxAttempts: 8, maxDelayMs: 60_000 },
      networkError: { maxAttempts: 0 },
      maxRetryAfterMs: 120_000,
    },
  });
  return bgg;
}

// ## Caching
export async function cachingMemory() {
  const bgg = BggClient.Create({ apiKey, cache: {} });

  // Or size and expire it yourself:
  const cache = new MemoryCache({ maxEntries: 5000 });
  const tuned = BggClient.Create({ apiKey, cache: { adapter: cache, ttlMs: 6 * 60 * 60 * 1000 } });
  await cache.clear();
  return [bgg, tuned];
}

export function cachingRedis() {
  const storage = createStorage({ driver: redisDriver({ url: process.env.REDIS_URL, base: 'bgg' }) });

  const bgg = BggClient.Create({
    apiKey: process.env.BGG_API_KEY,
    cache: { adapter: storage, ttlMs: 24 * 60 * 60 * 1000 },
  });
  return bgg;
}

// ## Timeouts and cancellation
export async function timeoutDeadline() {
  const game = await bgg.thing.query({ id: 174430 }, { signal: AbortSignal.timeout(10_000) });
  return game;
}

export function clientWideSignal() {
  const controller = new AbortController();
  const shutdownSafe = BggClient.Create({ apiKey, signal: controller.signal });
  process.on('SIGTERM', () => controller.abort());
  return shutdownSafe;
}

// ## Pagination
export async function paginationProgress() {
  await bgg.thing.queryWithProgress(
    { id: ids, stats: 1 },
    { limit: 20 },
    ({ current, total, data }) => console.log(`page ${current}/${total}: ${data.length} games`),
  );
}

export async function paginationIterate() {
  for await (const play of bgg.plays.iterate({ username: 'Aldie' })) {
    console.log(play.date, play.item.name);
  }

  const members = await bgg.guild.queryAll({ id: 1303 }, { maxPages: 4 });
  const threads = await bgg.forum.queryAll({ id: 19 });
  return [members, threads];
}

// ## Field types and extras
export function utcDate() {
  const day = play.date?.toISOString().slice(0, 10); // '2024-03-01'
  return day;
}

export function openUnions() {
  for (const poll of game?.polls ?? []) {
    switch (poll.name) {
      case 'suggested_numplayers':
        console.log(poll.results.map((r) => r.numplayers));
        break;
      case 'suggested_playerage':
      case 'language_dependence':
        console.log(poll.totalvotes);
        break;
      default:
        // A poll kind added in a later 1.x release.
        break;
    }
  }
}

export function extrasExample() {
  const attribute = game?.extras['@_someNewAttribute'] as string | undefined;
  const unknownPolls = game?.extras['poll'];
  return [attribute, unknownPolls];
}

// ## Text decoding
export function decodingOff() {
  const raw = BggClient.Create({ apiKey, parse: { decodeHtmlEntities: false } });
  // Text as the XML parser gives it: BGG's double-encoded `&#10;` stays as is.
  return raw;
}
