![GitHub release (latest by date)](https://img.shields.io/github/v/release/krzysztof-fijolek/bgg-ts-client?color=4ea8ff&style=for-the-badge)

# bgg-ts-client

A fully typed TypeScript client for the [BoardGameGeek XML API v2](https://boardgamegeek.com/wiki/page/BGG_XML_API2). It is polite to BGG by default, reports every failure as one structured error, and runs on servers, edge runtimes and (through your own proxy) in browsers.

- **Typed end to end.** Every request parameter and every response field has a type, and the DTOs are plain interfaces.
- **All 11 endpoints:** thing, family, forumlist, forum, thread, user, guild, plays, collection, search, hot.
- **Polite by default.** One shared request queue per host (500 ms apart), retries with back-off for BGG's queueing (202), rate limits (429/503), server errors and network failures, `Retry-After` honoured, and a 30 s timeout per attempt.
- **One error type.** Every failure is a `BggClientError` with a `kind` you can `switch` on.
- **Optional cache:** in memory, or any [unstorage](https://unstorage.unjs.io) driver (Redis, Cloudflare KV, the file system, …).
- **Pagination helpers:** `iterate()` / `queryAll()` for plays, guild members and forum threads, and `queryWithProgress()` for large id batches.
- **Runs anywhere `fetch` does:** Node ≥ 18 (CommonJS and ESM), Deno, Bun, Cloudflare Workers, and browsers through a proxy.
- **Survives schema drift.** Attributes and elements BGG adds land in `extras` instead of being dropped.

> **Powered by BGG.** This is an unofficial client. All data comes from [BoardGameGeek](https://boardgamegeek.com), and using it is subject to BGG's terms: show the "Powered by BGG" attribution wherever you display the data, and read [Using BGG data](#using-bgg-data) before you ship.

> This project began as a fork of [boardgamegeekclient](https://github.com/LearningProcesss/boardgamegeekjsclient) by [learningprocesss](https://github.com/LearningProcesss). It is now developed and maintained independently.

![](docs/thing.gif)

---

## Table of contents

- [Authentication](#authentication)
- [Install and requirements](#install-and-requirements)
- [Quick start](#quick-start)
- [Endpoints](#endpoints)
- [Options reference](#options-reference)
- [Creating a client](#creating-a-client)
- [Browser and proxy](#browser-and-proxy)
- [Upgrading to 1.0](#upgrading-to-10)
- [Migrating from 0.2.x / `boardgamegeekclient`](#migrating-from-02x--boardgamegeekclient)
- [Errors](#errors)
- [Throttling, retries and rate limits](#throttling-retries-and-rate-limits)
- [Caching](#caching)
- [Timeouts and cancellation](#timeouts-and-cancellation)
- [Pagination](#pagination)
- [Field types and `extras`](#field-types-and-extras)
- [Text decoding](#text-decoding)
- [Using BGG data](#using-bgg-data)
- [Stability promise](#stability-promise)
- [Changelog](#changelog)

---

## Authentication

BGG answers no XML API request without an application token. Register your application at **https://boardgamegeek.com/applications** to get one, then pass it as `apiKey`:

```ts
import { BggClient } from 'bgg-ts-client';

export const bgg = BggClient.Create({ apiKey: process.env.BGG_API_KEY });
```

The token is sent as `Authorization: Bearer <apiKey>`.

- **It is required for BGG hosts.** A BGG host is `boardgamegeek.com`, `rpggeek.com`, `videogamegeek.com`, `geekdo.com`, or any subdomain of them. The default `baseUrl` is one.
- **No token, no request.** When a call to a BGG host has no key, it rejects with a `BggClientError` of `kind 'auth'` (its `cause` is a `BggAuthError` with `reason 'missing-token'`). This happens before anything is sent: `fetch` is never called.
- A missing key does not throw at construction, because a per-call key can supply it. A **blank** key (an environment variable that is set but empty) does: `BggValidationError`.
- **Per-user tokens.** Pass `apiKey` per call. It overrides the client key for that call only:

  ```ts
  const collection = await bgg.collection.query({ username: 'Aldie' }, { apiKey: userToken });
  ```

- **The only key-less setup is a server-side proxy that adds the token.** Point `baseUrl` at a host that is not a BGG host and omit `apiKey`. The client then sends no `Authorization` header at all, and the proxy injects it. See [Browser and proxy](#browser-and-proxy).

> **Warning:** a token shipped to a browser is visible to anyone who uses the page (DevTools, the network tab, the bundle). Never put it in client code or in a public build variable such as `NEXT_PUBLIC_*` or `VITE_*`. Browsers go through your proxy.

Tokens and cookies never appear in error messages, in `bodyPreview`, in `url` or in cache keys, even when a proxy echoes the request back in its reply. The whole `Cookie` value is masked, and so is each cookie's own value of 4 characters or more; a shorter value is masked only where it appears inside the whole header.

**Cookie (private collections).** `cookie` is sent as a `Cookie` header, for data that only a signed-in user can see (such as `showprivate: 1` on a collection). It works client-wide or per call. A request that carries a cookie is never cached. Keep cookies on the server: browsers do not send cross-origin cookies for `boardgamegeek.com`.

## Install and requirements

```bash
npm install bgg-ts-client
# or
yarn add bgg-ts-client
# or
pnpm add bgg-ts-client
```

| Requirement | |
|---|---|
| Node | **≥ 18**, for all of 1.x. Any runtime with a global `fetch` works (Deno, Bun, Cloudflare Workers); elsewhere pass the `fetch` option. |
| Browsers | Evergreen browsers that run ES2020 and have `fetch` and `AbortController`. BGG sends no CORS headers, so a browser needs [a proxy](#browser-and-proxy). |
| Output | **ES2020** (`?.`, `??`). A bundler that targets older syntax must transpile the package. |
| TypeScript | **≥ 4.9** for consumers. |
| Dependencies | One: `fast-xml-parser`. |

The package ships CommonJS, ESM and type declarations. Everything public is exported from the root; deep imports (`bgg-ts-client/dist/...`) are refused by the `exports` map. Types are type-only exports, so import them with `import type` (this matters under `verbatimModuleSyntax`):

```ts
import { BggClient, BggClientError } from 'bgg-ts-client';
import type { BggThingDto, IThingRequest } from 'bgg-ts-client';
```

`BggClient` is also the default export, under every condition (Node ESM, CommonJS and the `browser` condition), and `require('bgg-ts-client')` works the same way.

## Quick start

### On a server

Node, Deno, Bun, Workers: anywhere the token can stay secret.

```ts
import { BggClient } from 'bgg-ts-client';

const bgg = BggClient.Create({ apiKey: process.env.BGG_API_KEY });

const game = await bgg.thing.query({ id: 174430, stats: 1 });
if (game) {
  console.log(game.names.find((n) => n.type === 'primary')?.value); // "Gloomhaven"
  console.log(game.statistics?.averageweight);
}
```

### In a browser, through your proxy

```ts
import { BggClient } from 'bgg-ts-client';

// No apiKey: the proxy adds the token on the server.
const bgg = BggClient.Create({ baseUrl: 'https://bgg-proxy.example.workers.dev' });

const hot = await bgg.hot.query({ type: 'boardgame' });
```

Two ready-to-use proxies (a Cloudflare Worker and Express) are in [Browser and proxy](#browser-and-proxy).

## Endpoints

Each endpoint is a property of the client, named after the BGG endpoint. Every one has `query(request, options?)`, where `options` are the [per-call options](#requestoptions-per-call).

| Property | `query` resolves to | Not found | Also has |
|---|---|---|---|
| `thing` | `BggThingDto \| undefined` for `id: number`; `BggThingDto[]` for `id: number[]` | `undefined` / left out of the array | `queryWithProgress` |
| `family` | `BggFamilyDto \| undefined` / `BggFamilyDto[]`, as above | as above | `queryWithProgress` |
| `forumlist` | `BggForumlistDto \| undefined` | see below | — |
| `forum` | `BggForumDto \| undefined` | see below | `iterate` / `queryAll` (threads) |
| `thread` | `BggThreadDto \| undefined` | `undefined` | — |
| `user` | `BggUserDto \| undefined` | `undefined` | — |
| `guild` | `BggGuildDto \| undefined` | `undefined` | `iterate` / `queryAll` (members) |
| `plays` | `BggPlaysDto` (wrapper; plays on `.plays`) | — | `iterate` / `queryAll` (plays) |
| `collection` | `BggCollectionDto` (wrapper; items on `.items`) | — | — |
| `search` | `BggSearchDto` (wrapper; results on `.items`) | — | — |
| `hot` | `BggHotDto[]` | — | — |

`client.play` is a deprecated alias of `client.plays`.

**Not found is `undefined`, not an error.** BGG signals a missing entity in several ways; the client turns each into the same result:

- `thing` and `family`: a single unknown id resolves to `undefined`; unknown ids in an array are left out. An id array comes back in request order, each id once.
- `thread` and `guild`: BGG's `<error>` reply ("Thread Not Found", "Not Found") resolves to `undefined`.
- `user`: BGG answers an unknown name with HTTP 404, which resolves to `undefined`. This is the only endpoint where a 404 means "not found"; elsewhere it is an `http` error.
- `forum`: BGG answers an unknown forum id with its HTML home page, so the call **rejects with `kind 'non-xml'`**. It does not resolve to `undefined`, because an HTML reply is also what a Cloudflare challenge or a broken proxy looks like.
- `forumlist`: BGG answers any id with its default list of forums, so an unknown id cannot be detected.
- `collection`, `plays`, `search`: BGG's `<errors>` document (for example "Invalid username specified") rejects with `kind 'bgg-error'`, and so do its `<error message="…"/>` and `<div class="messagebox error">` replies.
- On any endpoint, a 200 XML reply whose root element is not the endpoint's (`<items>`, `<plays>`, `<guild>`, …) rejects with `kind 'parse'` rather than resolving to an empty result. A root `<error>` is `bgg-error`, except on `thread` and `guild`, where it means not found.

### thing

```ts
const game = await bgg.thing.query({ id: 174430, stats: 1, versions: 1 });
game?.statistics?.average;       // rating
game?.statistics?.averageweight; // complexity
game?.versions?.length;

const games = await bgg.thing.query({ id: [174430, 13, 999999999] });
// BggThingDto[] in request order; the unknown id is left out
```

An id array of any length is split into requests of 20 ids (BGG's cap), fetched one after another.

### family

```ts
const family = await bgg.family.query({ id: 8374 });
console.log(family?.name.value, family?.links.length);
```

### forumlist

```ts
const list = await bgg.forumlist.query({ id: 174430, type: 'thing' });
for (const forum of list?.forums ?? []) {
  console.log(forum.title, forum.numthreads);
}
```

### forum

```ts
const forum = await bgg.forum.query({ id: 19, page: 1 });
console.log(forum?.threads.map((t) => t.subject));
```

### thread

```ts
const thread = await bgg.thread.query({ id: 1082079, count: 15 });
console.log(thread?.articles[0]?.body);
```

### user

```ts
const user = await bgg.user.query({ name: 'Aldie', buddies: 1, top: 1 });
console.log(user?.yearregistered, user?.buddies?.length); // buddies is undefined unless requested
```

### guild

```ts
const guild = await bgg.guild.query({ id: 1303, members: 1, sort: 'date' });
console.log(guild?.name, guild?.members?.count); // members is undefined unless requested
```

### plays

```ts
const page = await bgg.plays.query({ username: 'Aldie' });
console.log(page.total);
for (const play of page.plays) {
  console.log(play.date, play.item.name, play.players.length);
}
```

### collection

```ts
const collection = await bgg.collection.query({ username: 'Aldie', own: 1, stats: 1 });
for (const item of collection.items) {
  console.log(item.name, item.status.own, item.stats?.rating.average);
}
```

BGG queues large collection requests and answers HTTP 202 until the data is ready. The client retries them (the `queued` bucket) until the data arrives.

### search

```ts
const results = await bgg.search.query({ query: 'gloomhaven', type: 'boardgame', exact: 1 });
console.log(results.total, results.items.map((i) => `${i.name.value} (${i.yearpublished})`));
```

### hot

```ts
const hot = await bgg.hot.query({ type: 'boardgame' });
console.log(hot.slice(0, 10).map((h) => `${h.rank}. ${h.name}`));
```

## Options reference

Every option is optional. Option types are checked when the client is built; a wrong type throws `BggValidationError` (`kind 'validation'`).

### `BggClientOptions` (for `BggClient.Create`)

| Option | Type | Default | Since | Notes |
|---|---|---|---|---|
| `apiKey` | `string` | none | 0.2 (optional since 1.0) | Sent as `Authorization: Bearer <apiKey>`. Required at call time for BGG hosts ([Authentication](#authentication)). A blank value throws. |
| `cookie` | `string` | none | 0.3 | Sent as `Cookie`. Turns the cache off. |
| `baseUrl` | `string` | `BGG_API_BASE_URL` (`'https://boardgamegeek.com/xmlapi2'`) | 1.0 | Root of XML API v2. An absolute `http(s)` URL with no query string, fragment or userinfo; trailing slashes are dropped. Requests go to `${baseUrl}/${endpoint}?${query}`. Plain `http` to a host other than a loopback address logs a warning (once per `baseUrl`, and only when the client has an `apiKey` or `cookie`). |
| `fetch` | `FetchLike` | `globalThis.fetch`, looked up on each call | 1.0 | Native `fetch`, undici and node-fetch v3 all fit. Also the supported mocking seam. |
| `headers` | `Record<string, string>` | none | 1.0 | Extra headers on every request. `Authorization`, `Cookie` and `User-Agent` (any letter case) are ignored here. An invalid header name throws. |
| `userAgent` | `string \| false` | `bgg-ts-client/<VERSION>` | 1.0 | Sent from server runtimes only (Cloudflare Workers included), never from browsers or browser web workers. `false` sends none. |
| `timeoutMs` | `number` | `30000` | 1.0 | Per attempt. `0` disables it. At most `2147483647` (the timer limit). |
| `signal` | `AbortSignal` | none | 1.0 | Client-wide cancellation. Once it aborts, every call rejects with `kind 'aborted'`. |
| `retry` | `RetryOptions` | see [Retries](#retries) | 0.3 | Per-bucket overrides; omitted or `undefined` fields keep their defaults. `maxAttempts` must be a non-negative integer, the delays non-negative numbers. |
| `retry.maxRetryAfterMs` | `number` | `60000` | 1.0 | A 429/503 whose `Retry-After` is longer rejects at once instead of waiting. |
| `throttle` | `ThrottleOptions \| Limiter \| false` | the shared 500 ms limiter for this `baseUrl` | 1.0 | `{ minIntervalMs }`: a private limiter. A `Limiter`: used as given. `false`: no throttle. |
| `throttle.minIntervalMs` | `number` | `500` | 1.0 | Minimum gap between request starts. |
| `cache` | `CacheOptions \| false` | off | 1.0 | `{}` turns on a `MemoryCache` with a 1 h TTL. |
| `cache.adapter` | `CacheAdapter` | `new MemoryCache()` | 1.0 | Any unstorage `Storage` fits. |
| `cache.ttlMs` | `number` | `3600000` | 1.0 | `0` stores nothing. |
| `cache.key` | `(url: string) => string` | `url => 'bgg:' + url` | 1.0 | |
| `parse.decodeHtmlEntities` | `boolean` | `true` | 1.0 | See [Text decoding](#text-decoding). |

`new MemoryCache({ maxEntries })` defaults to 1000 entries (LRU). `new IntervalLimiter({ minIntervalMs })` defaults to 500 ms.

### `RequestOptions` (per call)

The second argument of every `query`, and part of the options of `queryWithProgress`, `iterate` and `queryAll`. A value of the wrong type rejects with `kind 'validation'` before any request.

| Option | Type | Default | Since | Notes |
|---|---|---|---|---|
| `apiKey` | `string` | the client's `apiKey` | 1.0 | For this call only. A blank value counts as absent. |
| `cookie` | `string` | the client's `cookie` | 1.0 | For this call only; turns the cache off for it. |
| `signal` | `AbortSignal` | none | 1.0 | Cancels this call (`kind 'aborted'`). |
| `timeoutMs` | `number` | the client's `timeoutMs` | 1.0 | Per attempt; `0` disables it. At most `2147483647`. |
| `cache` | `boolean` | use the client's cache | 1.0 | `false` skips the cache (no read, no write). `true` does nothing when no cache is configured. |

### `ProgressOptions` (for `queryWithProgress`)

`RequestOptions` plus:

| Option | Type | Default | Since | Notes |
|---|---|---|---|---|
| `limit` | `number` | the endpoint limit: thing 20, family 1 | 0.2 (optional since 1.0) | Ids per request. A positive integer; larger values are capped at the endpoint limit. |

### `IterateOptions` (for `iterate` and `queryAll`)

`RequestOptions` plus:

| Option | Type | Default | Since | Notes |
|---|---|---|---|---|
| `maxPages` | `number` | no limit | 1.0 | Stop after this many pages. A positive integer, checked when `iterate()` is called. |

## Creating a client

`BggClient.Create(options)` is the only way to build a client, and it **returns a new client on every call**. Create it once in a module, export it, and reuse it everywhere:

```ts
// bgg.ts
import { BggClient } from 'bgg-ts-client';

export const bgg = BggClient.Create({ apiKey: process.env.BGG_API_KEY, cache: {} });
```

- A client holds its own cache and its private limiter, if it has one. Creating one per request throws the cache away each time.
- **Extra clients stay polite.** Unless you set `throttle`, every client in the process with the same `baseUrl` shares one request queue, even across the ESM and CJS copies of the package. Creating a client per request or per user token does not multiply the request rate.
- For per-user tokens, one shared client plus a per-call `apiKey` is usually simplest.
- Construction errors throw synchronously as `BggValidationError` (`endpoint: 'client'`): an invalid `baseUrl`, a blank `apiKey`, a credential or header containing a line break or other control character, an option of the wrong type, or no `fetch` available.
- Subclassing `BggClient` is not supported, and `instanceof BggClient` across the ESM and CJS copies is not promised. (Error `instanceof` checks do work across copies.)

## Browser and proxy

**BGG serves no CORS headers**, so a browser cannot call the XML API directly. And even if it could, the token would be visible to every user. The supported pattern is a small proxy that you own:

1. it **injects `Authorization: Bearer <token>`** on the server, so the token never reaches the browser;
2. it **authenticates its callers or allows only your origins**, and **rate-limits** them, so it is not an open relay that anyone can use to spend your token and get you blocked;
3. it forwards only the XML API endpoints, and adds CORS headers for your origin.

In the browser, point `baseUrl` at the proxy and leave `apiKey` out:

```ts
const bgg = BggClient.Create({ baseUrl: 'https://bgg-proxy.example.workers.dev' });
```

With no key, the client sends no `Authorization` header (and browsers never get a `User-Agent` from it), so each call is a plain GET that needs **no CORS preflight**. Adding custom `headers` in the browser would bring the preflight back.

### Cloudflare Worker proxy

```ts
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
```

The `RATE_LIMITER` binding is Cloudflare's [rate limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/), configured in `wrangler.toml`. Browser client: `baseUrl: 'https://<your-worker>.workers.dev'`.

### Express proxy

```ts
import express from 'express';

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
```

Notes on both recipes:

- The `Origin` check stops other websites from using your proxy from their visitors' browsers. A script outside a browser can fake the header, which is why the rate limit matters. If your app has signed-in users, check their session instead of (or as well as) the origin.
- Passing `Retry-After` through (and exposing it to the page) lets the client back off the way BGG asked.
- Keep cookie-authenticated calls (private collections) on the server.

## Upgrading to 1.0

1.0 ships every breaking change at once, so that later 1.x releases never break anything (see the [stability promise](#stability-promise)). The same list, with a migration line for each item, is in [CHANGELOG.md](CHANGELOG.md).

**Quick checklist:**

- [ ] Run on Node ≥ 18 (or pass `fetch`), with a bundler that understands ES2020.
- [ ] Import everything from `bgg-ts-client` itself, and replace the removed root exports.
- [ ] Create the client once and reuse it.
- [ ] Drop the `[0]` after `thing` / `family` (single id), `user`, `guild`, `forum`, `thread` and `forumlist`, and handle `undefined`.
- [ ] Rename `client.play` to `client.plays`.
- [ ] Pass progress handlers as the third argument of `queryWithProgress`.
- [ ] Handle errors by `err.kind`, including the new `'non-xml'`, `'validation'`, `'auth'`, `'blocked'` and `'network'`.
- [ ] Delete your own HTML-entity decoding and your own URL-encoding of query values.
- [ ] Review the new defaults (throttle, timeout, User-Agent, text decoding), or restore the 0.x ones:

**Restore 0.x behaviour.** These options turn off every new default. (They do not bring back the 0.x API shapes: the single-object returns and the error types stay.)

```ts
const bgg = BggClient.Create({
  apiKey: process.env.BGG_API_KEY,
  throttle: false,
  timeoutMs: 0,
  parse: { decodeHtmlEntities: false },
  userAgent: false,
});
```

### Node ≥ 18 and native `fetch`

`isomorphic-unfetch` is gone. The client uses the global `fetch`, or the one you pass.

```ts
// 0.x: isomorphic-unfetch supplied fetch on any Node version
// 1.0: Node 18+ has a global fetch. Pass one to use undici, node-fetch v3, or a test double:
const bgg = BggClient.Create({ apiKey, fetch: (url, init) => globalThis.fetch(url, init) });
```

### ES2020 output

The published JavaScript uses `?.` and `??`. A bundler that targets older syntax must transpile the package:

```js
// webpack 4 cannot parse `?.`: send the package through babel-loader
{ test: /\.js$/, include: /node_modules[\\/]bgg-ts-client/, use: 'babel-loader' }
```

### Deep imports are refused

```ts
// 0.x
import { BggThingDto } from 'bgg-ts-client/dist/esm/dto/concrete/BggThingDto';
// 1.0: everything public is at the root
import type { BggThingDto } from 'bgg-ts-client';
```

### Removed root exports

`IFetcher`, `DEFAULT_RETRY_OPTIONS`, `ResolvedRetryOptions`, `PaginationRequestDto`, `IRequest` and `Range` are no longer exported.

```ts
// 0.x
import { DEFAULT_RETRY_OPTIONS, IFetcher, IRequest } from 'bgg-ts-client';
// 1.0: configure through options; the retry defaults are listed under "Retries"
import type { FetchLike, RetryOptions, IThingRequest } from 'bgg-ts-client';
const retry: RetryOptions = { rateLimited: { maxAttempts: 8 } };
```

Use the `fetch` option where you implemented `IFetcher`, a concrete request type (or `object`) for `IRequest`, and `number` for `Range`.

### `Create` no longer returns a shared singleton

```ts
// 0.x: true. Every Create() returned the first client and ignored the new options.
// 1.0: false. Each call builds a new client, so create it once, export it and reuse it.
BggClient.Create({ apiKey }) === BggClient.Create({ apiKey });
```

### Single-entity endpoints return one object

`thing.query({ id })[0]` becomes `thing.query({ id })`. The same goes for `family` with one id, and for `user`, `guild`, `forum`, `thread` and `forumlist`. Not found is `undefined`.

```ts
// 0.x
const [game] = await bgg.thing.query({ id: 174430 });
// 1.0
const game = await bgg.thing.query({ id: 174430 });         // BggThingDto | undefined
const games = await bgg.thing.query({ id: [174430, 13] });  // BggThingDto[]
const user = await bgg.user.query({ name: 'Aldie' });       // BggUserDto | undefined
```

### `client.play` → `client.plays`

```ts
await bgg.play.query({ username: 'Aldie' });  // 0.x (still works, deprecated)
await bgg.plays.query({ username: 'Aldie' }); // 1.0
```

### New `queryWithProgress` signature

The `progressHandler` property is gone; the handler is the third argument. `limit` is optional (it defaults to the endpoint limit). An error thrown by your handler reaches you unchanged and stops paging. `forumlist` has no `queryWithProgress`.

```ts
// 0.x
bgg.thing.progressHandler = (p) => console.log(p.current, p.total);
await bgg.thing.queryWithProgress({ id: ids }, { limit: 20 });
// 1.0
await bgg.thing.queryWithProgress({ id: ids }, {}, (p) => console.log(p.current, p.total));
```

### `queryWithProgress` rejects with `BggClientError`

```ts
try {
  await bgg.thing.queryWithProgress({ id: ids });
} catch (err) {
  // 0.x: err was the bare BggApiError. 1.0: the envelope, with the HTTP error on err.cause.
  if (BggClientError.is(err) && err.kind === 'rate-limited') console.warn('slow down');
}
```

### An invalid `baseUrl` throws at construction

A missing scheme, a query string, a fragment and userinfo all throw `BggValidationError` synchronously.

```ts
// 0.x: accepted; every request then failed. 1.0: both throw BggValidationError.
BggClient.Create({ baseUrl: 'localhost:3000/bgg' });                // no scheme
BggClient.Create({ baseUrl: 'https://proxy.example.com/bgg?k=1' }); // query string
```

### HTML or text replies reject with `kind 'non-xml'`

```ts
// 0.x: an HTML maintenance page resolved to empty results. 1.0: it rejects.
if (BggClientError.is(err) && err.kind === 'non-xml') {
  // A Cloudflare challenge, a maintenance page, or a misconfigured proxy.
}
```

### Text decoding is on by default

```ts
// 0.x: you decoded entities yourself
const description = decode(game.description);
// 1.0: already decoded. To get 0.x text back:
BggClient.Create({ apiKey, parse: { decodeHtmlEntities: false } });
```

### Throttling is on by default

```ts
// 1.0: one request start every 500 ms per host, shared by every client
BggClient.Create({ apiKey, throttle: false });                   // 0.x: no throttle
BggClient.Create({ apiKey, throttle: { minIntervalMs: 2000 } }); // slower, private to this client
```

### A 30 s timeout per attempt

```ts
BggClient.Create({ apiKey, timeoutMs: 0 });                                // 0.x: no timeout
await bgg.collection.query({ username: 'Aldie' }, { timeoutMs: 120_000 }); // longer, for one call
```

### `/thing` is chunked at 20 ids

BGG caps `/thing` at 20 ids. `query()` still takes any number; it now sends 20 per request (0.x sent 50). The `queryWithProgress` page size is capped at the endpoint limit.

```ts
const games = await bgg.thing.query({ id: ids });                     // 100 ids → 5 requests
await bgg.thing.queryWithProgress({ id: ids }, { limit: 50 }, onPage); // limit is capped at 20
```

### Invalid requests reject before any HTTP call

A request that is not an object, a missing required field, an id that is not a positive safe integer, an id array on an endpoint that takes one id (`forumlist`, `forum`, `thread`, `guild`, `plays`), an empty id array, an empty or whitespace-only `query` / `name` / `username`, a `plays` request with neither `username` nor `id`, or a string with an unpaired UTF-16 surrogate. An empty array in any other field (`type: []`) is left out of the URL, like `undefined`.

```ts
// 0.x: sent to BGG. 1.0: rejects with kind 'validation'; nothing is sent.
await bgg.thing.query({ id: [] });
await bgg.plays.query({});
```

### Auth errors: `missing-token`, 401 and 403

```ts
// No key for a BGG host: kind 'auth', reason 'missing-token', and nothing is sent.
// HTTP 401: kind 'auth', reason 'rejected'. HTTP 403: kind 'blocked' (BggBlockedError).
if (BggClientError.is(err) && err.cause instanceof BggAuthError && err.cause.reason === 'missing-token') {
  console.error('Set apiKey: https://boardgamegeek.com/applications');
}
```

### Network failures are `BggNetworkError`

```ts
// 0.x: err.cause was a raw TypeError from fetch
// 1.0: err.cause is a BggNetworkError (the original error is on its .cause)
if (BggClientError.is(err) && err.kind === 'network') console.warn(err.cause?.message);
```

An error the client cannot classify now gets `kind 'unknown'` and is not retried.

### `BggTimeoutError` is now `BggQueuedError`

```ts
// 0.x
if (err.cause?.name === 'BggTimeoutError') { /* no longer matches */ }
// 1.0 (`instanceof BggTimeoutError` still works: it is a deprecated alias of the same class)
if (err.cause instanceof BggQueuedError) { /* or: err.kind === 'queued-timeout' */ }
```

### A long `Retry-After` rejects at once

```ts
// 1.0: a 429/503 asking for more than 60 s rejects at once with BggRateLimitError (kind 'rate-limited')
BggClient.Create({ apiKey, retry: { maxRetryAfterMs: 300_000 } }); // wait up to 5 minutes instead
```

### A `User-Agent` header is sent from servers

```ts
// 1.0 sends `User-Agent: bgg-ts-client/<version>` from server runtimes, never from browsers
BggClient.Create({ apiKey, userAgent: 'my-app/2.1 (+https://my-app.example.com)' });
BggClient.Create({ apiKey, userAgent: false }); // 0.x: none
```

### Query values are URL-encoded

```ts
// 0.x: you encoded values yourself
await bgg.search.query({ query: encodeURIComponent('Ticket to Ride: Europe') });
// 1.0: pass the raw value; encoding it yourself now double-encodes it
await bgg.search.query({ query: 'Ticket to Ride: Europe' });
```

### Request type fixes

`PlaysSubtype` is a real union (it accepted any string). Search, hot and user requests have no `id`. Collection requires `username`, and its `id` can be an array. Search `exact` is `0 | 1`.

```ts
await bgg.collection.query({ username: 'Aldie', id: [13, 822] });
await bgg.search.query({ query: 'catan', exact: 1 });
await bgg.plays.query({ username: 'Aldie', subtype: 'boardgame' });
```

### DTO output fixes

```ts
// 0.x: members was always there, with count 0 when not requested. 1.0: undefined unless members: 1.
const guild = await bgg.guild.query({ id: 1303 });
guild?.members; // undefined
// 0.x: a poll with an unknown name was labelled 'language_dependence'. 1.0: it is left out of polls.
const unmodelledPolls = game?.extras['poll'];
```

## Migrating from 0.2.x / `boardgamegeekclient`

bgg-ts-client began as a fork of `boardgamegeekclient`, and 0.2.x still has its API. Go straight to 1.0: make the changes below, then work through [Upgrading to 1.0](#upgrading-to-10).

**Deep imports → the root.**

```ts
// 0.2.x / boardgamegeekclient
import { BggThingDto } from 'boardgamegeekclient/dist/esm/dto';
// 1.0
import type { BggThingDto } from 'bgg-ts-client';
```

**`collection` returns one wrapper** (and so do `plays` and `search`). Items are on `.items` (`.plays` for plays).

```ts
// 0.2.x
const [collection] = await client.collection.query({ username: 'Aldie' });
// 1.0
const collection = await bgg.collection.query({ username: 'Aldie' });
collection.items.length;
```

**Statistics are flat.** `statistics.ratings.averageweight` → `statistics.averageweight` (and the same for `average`, `ranks`, …).

```ts
game.statistics.ratings.averageweight; // 0.2.x
game?.statistics?.averageweight;       // 1.0
```

**Poll `resultItemList` → `results`.** `polls` is a union on `name`, each variant with its own typed `results`.

```ts
const poll = game?.polls.find((p) => p.name === 'suggested_numplayers');
if (poll?.name === 'suggested_numplayers') poll.results.map((r) => r.numplayers);
```

**`game.stats` is optional.** A section you did not request is `undefined`: `thing.statistics` without `stats: 1`, a collection item's `stats` without `stats: 1`, and likewise `videos`, `comments`, `marketplace` and `versions`. Use `?.`.

**`SyntaxError` checks → `BggClientError` with `kind`.** A reply that is not XML used to surface as a `SyntaxError` or as empty data. Now every failure is a `BggClientError`; see [Errors](#errors).

```ts
// 0.2.x: if (err instanceof SyntaxError) …
if (BggClientError.is(err) && (err.kind === 'non-xml' || err.kind === 'parse')) console.warn(err.message);
```

**Numbers are no longer coerced from text.** The client never guesses a type from what a string looks like. Text fields stay strings even when they look numeric (a game named "1830", a version's `productcode`, a player's `score`); fields typed `number` are always numbers, `boolean` fields are booleans, and dates are `Date`.

**Drop your own entity decoding.** Descriptions and names arrive decoded (`&amp;#10;` → a line break). Decoding them a second time corrupts text that really contains something like `&lt;`. See [Text decoding](#text-decoding).

## Errors

Every rejection from `query`, `queryWithProgress`, `iterate` and `queryAll` is a **`BggClientError`**. Two things are not wrapped: an error thrown by your own `onProgress` handler, and an error thrown by your own code inside a `for await` loop over `iterate()`.

- `err.kind` is the primary way to tell failures apart.
- `err.cause` holds the specific error (`BggApiError`, `BggParseError`, …). `BggValidationError` and `BggAbortError` are envelopes themselves.
- `err.endpoint` is the endpoint name (`'thing'`, `'plays'`, …; `'client'` for construction errors). `err.statusCode` is the HTTP status when there is one. `err.retriable` is `true` for the kinds worth retrying later.

| `kind` | Error (`cause`, unless noted) | When | `retriable` | What to do |
|---|---|---|---|---|
| `auth` | `BggAuthError` (`reason: 'missing-token' \| 'rejected'`) | No key for a BGG host (nothing is sent), or HTTP 401 | no | Set `apiKey`; check that the token is valid and approved. |
| `blocked` | `BggBlockedError` | HTTP 403: BGG blocked the caller (an IP or bot filter, not a token problem) | no | Slow down; check where requests come from. |
| `rate-limited` | `BggRateLimitError` (`retryAfterMs`, `attempts`) | 429/503 retries exhausted, or a `Retry-After` above `retry.maxRetryAfterMs` | yes | Wait at least `retryAfterMs`; lower your request rate. |
| `queued-timeout` | `BggQueuedError` (`attempts`) | BGG kept answering 202 ("queued") until the `queued` retries ran out | yes | Try again later; large collections take a while. |
| `server` | `BggApiError` with status ≥ 500 | Server errors after the `serverError` retries | yes | Try again later. |
| `http` | `BggApiError` | Any other HTTP status, such as 400 or 404 | no | Check the request; the body is in `bodyPreview`. |
| `bgg-error` | `BggApiError` with status 200 | BGG answered with an `<errors>` or `<error>` document (for example "Invalid username specified") | no | Read `err.cause.message`; fix the parameters. |
| `non-xml` | `BggParseError` (`reason: 'non-xml'`, `bodyKind: 'html' \| 'text'`) | A 200 reply that is HTML or text: a Cloudflare challenge, a maintenance page, a broken proxy, an unknown forum id | no | Check `baseUrl` and your proxy; try again later. |
| `parse` | `BggParseError` (`reason: 'empty' \| 'malformed'`) | An empty or malformed XML body, or XML whose root element is not the endpoint's | no | Report it, with `bodyPreview`. |
| `timeout` | `BggRequestTimeoutError` (`timeoutMs`) | Every attempt timed out (`timeoutMs`) | yes | Try again later, or raise `timeoutMs`. |
| `network` | `BggNetworkError` (original error on its `cause`) | DNS, connection or TLS failures after the `networkError` retries | yes | Check connectivity; try again later. |
| `aborted` | `BggAbortError` (the envelope; raw reason on `reason`) | Your per-call or client-wide `signal` aborted | no | Nothing: you asked for it. |
| `validation` | `BggValidationError` (the envelope) | Invalid options at construction, or an invalid request or call option | no | Fix the calling code. |
| `unknown` | anything else | An unexpected error, probably a bug | no | Report it. |

```ts
import { BggClientError } from 'bgg-ts-client';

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
```

`BggErrorKind` is an open union: new kinds may be added in a minor release, so always handle `default`. The same goes for `BggParseError['reason']`, `bodyKind` and `BggAuthError['reason']`.

**`BggClientError.is(err)`** is a type guard. It, and `err instanceof BggClientError` (and every other error class), work across the ESM and CJS copies of the package and across duplicate installs: each error carries a brand that the checks read.

Error message text, stack traces and the order of internal retries are not part of the API. A 4xx error's message is `HTTP <status> from BGG`, never the raw response body; the body is in `bodyPreview` (at most 500 characters, with tokens and cookies masked).

## Throttling, retries and rate limits

### The shared queue

By default, every client in the process with the same `baseUrl` shares one `IntervalLimiter` that lets a request start every **500 ms**. Base URLs are compared by scheme, host and path, so the host's letter case and a default port (`:443`) do not make a second queue. The limiters live on `globalThis` (under `Symbol.for('bgg-ts-client.limiters')`), so even the ESM and CJS copies of the package share them.

- Every attempt waits for a slot, retries included. A cache hit does not.
- The queue is first in, first out. A call whose signal aborts while it waits leaves the queue at once, with `kind 'aborted'`.
- After a 429/503, the client calls the limiter's `pause(wait)`, so the queued requests behind it back off too.
- The queue is per process. If you run many processes or instances against BGG, share a `Limiter` backed by something they all see.

```ts
import { BggClient, IntervalLimiter } from 'bgg-ts-client';

BggClient.Create({ apiKey, throttle: false });                    // no throttle
BggClient.Create({ apiKey, throttle: { minIntervalMs: 1000 } });  // a private queue, 1 s apart

// One queue shared by clients of different hosts (say, BGG and your proxy):
const limiter = new IntervalLimiter({ minIntervalMs: 1000 });
const direct = BggClient.Create({ apiKey, throttle: limiter });
const proxied = BggClient.Create({ baseUrl: 'https://bgg-proxy.example.com', throttle: limiter });
```

### Your own `Limiter`

A `Limiter` has an `acquire(signal?)` that resolves when a request may start, and an optional `pause(ms)`. `acquire` may resolve to a **release function**, which the client calls once the attempt settles (succeeded or failed). That is how a concurrency limit works:

```ts
import type { Limiter } from 'bgg-ts-client';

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
```

A limiter should reject with the signal's reason when the signal aborts while it waits, as above.

### Retries

Transient failures are retried automatically, each kind from its own budget:

| Bucket | Triggered by | `baseDelayMs` | `maxDelayMs` | `maxAttempts` |
|---|---|---|---|---|
| `queued` | HTTP 202 (BGG is preparing the data) | 2000 | 30000 | 8 |
| `rateLimited` | HTTP 429, 503 | 2000 | 30000 | 5 |
| `serverError` | other HTTP 5xx | 1000 | 10000 | 3 |
| `networkError` | `BggNetworkError` and per-attempt timeouts | 1000 | 10000 | 3 |

- `maxAttempts` counts **retries after the first attempt**. `maxAttempts: 0` turns a bucket's retries off. A field left `undefined` keeps its default, so `maxAttempts: process.env.X ? Number(process.env.X) : undefined` is safe; `NaN`, a negative or a fractional count throws at construction.
- Each retry waits `min(baseDelayMs × 2^n, maxDelayMs)`, ±25 % jitter. A longer `Retry-After` from BGG wins, up to `retry.maxRetryAfterMs` (default 60 000).
- On a 429/503 whose `Retry-After` is longer than `maxRetryAfterMs`, the call rejects at once with `kind 'rate-limited'` instead of sleeping.
- When a bucket runs out, the call rejects with `rate-limited`, `queued-timeout`, `server`, `network` or `timeout`.
- Never retried: 401 (`auth`), 403 (`blocked`), any other 4xx (`http`), `<errors>` replies, non-XML and parse errors, validation errors and aborts.

```ts
const bgg = BggClient.Create({
  apiKey,
  retry: {
    rateLimited: { maxAttempts: 8, maxDelayMs: 60_000 },
    networkError: { maxAttempts: 0 },
    maxRetryAfterMs: 120_000,
  },
});
```

## Caching

The cache is **off by default**. `cache: {}` turns on an in-memory cache with a one-hour TTL:

```ts
import { BggClient, MemoryCache } from 'bgg-ts-client';

const bgg = BggClient.Create({ apiKey, cache: {} });

// Or size and expire it yourself:
const cache = new MemoryCache({ maxEntries: 5000 });
const tuned = BggClient.Create({ apiKey, cache: { adapter: cache, ttlMs: 6 * 60 * 60 * 1000 } });
await cache.clear();
```

Any [unstorage](https://unstorage.unjs.io) `Storage` is a `CacheAdapter` as it is, so Redis, Cloudflare KV, the file system and the other drivers work without glue code. With Redis:

```ts
import { createStorage } from 'unstorage';
import redisDriver from 'unstorage/drivers/redis';

const storage = createStorage({ driver: redisDriver({ url: process.env.REDIS_URL, base: 'bgg' }) });

export const bgg = BggClient.Create({
  apiKey: process.env.BGG_API_KEY,
  cache: { adapter: storage, ttlMs: 24 * 60 * 60 * 1000 },
});
```

How it behaves:

- **Private requests are never cached.** A request with a cookie (client-wide or per call) is neither read from nor written to the cache, because a cookie may unlock private data.
- **Only good answers are stored:** a body is written only after the response parser has accepted it as the endpoint's data, so the cache never parses anything itself. BGG `<error>` / `<errors>` documents (a not-found `<error>` included), a 202 ("queued"), any failure, and HTML or text bodies are never written.
- **The key comes from the request URL only** (`'bgg:' + url` by default), so it never contains a token or cookie. The per-call `apiKey` does not change the key: BGG data is the same for every token. A call to a BGG host without a token is refused before the cache is consulted.
- The adapter stores `{ v: 1, body, expiresAt }` (the raw XML). The TTL is passed to the adapter in **seconds** (`{ ttl }`, the unstorage convention); the client also checks `expiresAt` itself, so adapters may ignore it.
- A cache hit skips both the throttle and the retry logic.
- Reads honour abort: an aborted call does not wait for a slow store. Writes are fire-and-forget: a response never waits for the write. On a runtime that may stop unfinished work once your handler returns (Cloudflare Workers, some serverless platforms), a write still pending then can be lost; the next call is simply a miss.
- An adapter that throws or rejects never fails a request: a failed read falls through to the network, and a failed write is ignored.
- Per call, `{ cache: false }` skips the cache entirely.

Cache on the server, not in the browser: one shared cache in front of BGG is what keeps your request volume low.

## Timeouts and cancellation

**Timeouts.** `timeoutMs` (default 30 000) limits each attempt, not the whole call. A timed-out attempt is retried from the `networkError` bucket; when those retries run out, the call rejects with `kind 'timeout'`. Because of retries and the throttle queue, a call can take longer than `timeoutMs`. For an overall deadline, pass a signal:

```ts
const game = await bgg.thing.query({ id: 174430 }, { signal: AbortSignal.timeout(10_000) });
```

**Cancellation.** A per-call `signal` cancels that call; a client-wide `signal` cancels every call of the client, now and later:

```ts
const controller = new AbortController();
const shutdownSafe = BggClient.Create({ apiKey, signal: controller.signal });
process.on('SIGTERM', () => controller.abort());
```

An abort takes effect at once wherever the call is: in flight, waiting in the throttle queue, sleeping between retries, or waiting for a cache read. The call rejects with a `BggAbortError` (`kind 'aborted'`), whose `reason` is the signal's reason. With `AbortSignal.timeout()` that reason is a `TimeoutError`, but the kind is still `'aborted'`.

## Pagination

### Large id batches: `queryWithProgress` (thing, family)

`thing.query` and `family.query` already split an id array into requests of the endpoint limit (thing 20, family 1) and fetch them one after another. `queryWithProgress` does the same, and reports each page as it arrives:

```ts
await bgg.thing.queryWithProgress(
  { id: ids, stats: 1 },
  { limit: 20 },
  ({ current, total, data }) => console.log(`page ${current}/${total}: ${data.length} games`),
);
```

- It resolves to `void`; `data` is always an array.
- `limit` must be a positive integer. It defaults to the endpoint limit, which is also the maximum: larger values are capped.
- An `async` handler is awaited before the next page is fetched. An error your handler throws, or a promise it returns that rejects, is rethrown unchanged (not as a `BggClientError`), and no more pages are fetched.
- Duplicate ids are removed before the ids are split into pages, so each id is fetched once.
- `forumlist` takes one id, so it has no `queryWithProgress`.

### Paged endpoints: `iterate` / `queryAll` (plays, guild, forum)

`iterate` walks BGG's pages for you and yields one item at a time; `queryAll` collects them all into an array.

```ts
for await (const play of bgg.plays.iterate({ username: 'Aldie' })) {
  console.log(play.date, play.item.name);
}

const members = await bgg.guild.queryAll({ id: 1303 }, { maxPages: 4 });
const threads = await bgg.forum.queryAll({ id: 19 });
```

| Client | Yields | Page size |
|---|---|---|
| `plays` | `BggPlayDto` | 100 |
| `guild` | `BggGuildMemberDto` (the request is sent with `members: 1`) | 25 |
| `forum` | `BggForumThreadDto` | 50 |

- Pages are fetched one after another, starting from `request.page ?? 1`. The next page is fetched only when your loop asks for it.
- The walk stops after a short page, once the total that BGG reports is reached, at an `undefined` page (an unknown guild yields nothing; an unknown forum rejects with `kind 'non-xml'`, as `query` does), or at a page identical to the previous one.
- `maxPages` stops it earlier. It must be a positive integer, and it is checked when `iterate()` is called, before anything is fetched (`queryAll` rejects).
- Each page goes through `query`, so validation, auth, the throttle, the cache, retries and abort all apply. Per-call options are passed to every page.
- An error thrown by your loop body propagates as is; leaving the loop early (`break`) stops the walk.

## Field types and `extras`

BGG's XML is all text. The DTOs give each value a real type:

- Numeric values are `number`; ids and counts are integers.
- Flags are `boolean`.
- Timestamps are `Date`.
- **Date-only values are UTC midnight.** `play.date` for `2024-03-01` is `2024-03-01T00:00:00.000Z`. Read it with the `getUTC*` methods, or `toISOString().slice(0, 10)`. The local getters show the previous day west of UTC.

  ```ts
  const day = play.date?.toISOString().slice(0, 10); // '2024-03-01'
  ```

- A missing, empty or unparseable value is `undefined`, and so is BGG's `0000-00-00` "never" date. `null` is never used, and `""` never stands in for a typed value. The key is always present (`field: T | undefined`); fields added in later 1.x releases are optional (`field?: T`).
- Values that are not reliably numeric stay strings: `score`, `startposition`, poll `numplayers` and poll `value`.
- Type-like output fields (`thing.type`, `link.type`, …) are plain `string`.
- A section you did not ask for is `undefined`: `thing.statistics`, `videos`, `comments`, `marketplace` and `versions`; `user.buddies`, `guilds`, `top` and `hot`; `guild.members`.
- DTOs are plain interfaces, not classes: spread them, `structuredClone` them, or build them yourself in tests.

**Open unions.** Some unions may gain members in a minor release: the request literal types (`ThingType`, `HotType`, …) and, on the output side, `BggNameDto.type` and the `BggPollDto` variants. When you `switch` over a value the library returns, handle `default`:

```ts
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
```

**`extras`.** Every entity DTO, and the `collection`, `plays` and `search` wrappers, has `extras: Record<string, unknown>`. What BGG sends that the typed schema does not model lands there instead of being dropped:

- an unmodelled attribute as `extras['@_<attribute>']`, with a string value;
- an unmodelled child element as `extras['<tag>']`, in an unspecified shape. A poll whose `name` the library does not know is in `thing.extras['poll']`.

```ts
const attribute = game?.extras['@_someNewAttribute'] as string | undefined;
const unknownPolls = game?.extras['poll'];
```

The contents of `extras` are best-effort and not covered by the stability promise. When a key becomes a typed field, it leaves `extras` in that same minor release, with a CHANGELOG note.

## Text decoding

BGG double-encodes much of its text: a description contains `&amp;#10;` where it means a line break. With `parse.decodeHtmlEntities` on (the default), the client decodes:

- numeric references (`&#10;`, `&#x2014;`), and the common named entities (`&amp;`, `&quot;`, `&nbsp;`, `&mdash;`, `&hellip;`, `&rsquo;`, the Latin-1 letters such as `&eacute;`, …);
- in element text, in attribute values and inside CDATA sections;
- once per value, on top of the XML parser's own entity handling. Unknown names and malformed references are left as they are.

**Control characters are always stripped**, even with decoding off: the characters that XML does not allow (U+0000–U+0008, U+000B, U+000C, U+000E–U+001F). Tab, line feed and carriage return stay.

```ts
const raw = BggClient.Create({ apiKey, parse: { decodeHtmlEntities: false } });
// Text as the XML parser gives it: BGG's double-encoded `&#10;` stays as is.
```

## Using BGG data

The data belongs to BoardGameGeek, and the XML API comes with terms. In short (BGG's own page is the authoritative version):

- **Non-commercial use is licensed; commercial use needs BGG's agreement.**
- **Attribution:** show the "Powered by BGG" logo, linked to BoardGameGeek, wherever you display the data.
- **No AI or LLM training** on BGG data.
- **Cache on the server** and keep your request volume low. The default 500 ms throttle is a floor, not a target.

Read **https://boardgamegeek.com/using_the_xml_api** before you ship.

## Stability promise

bgg-ts-client follows semantic versioning. From 1.0.0, every 1.x release is backwards compatible: code that compiles and works against 1.0 keeps compiling and working against any later 1.x.

**The public API is** everything exported from `bgg-ts-client` (and from any documented subpath such as `bgg-ts-client/zod`), the behaviour documented in this README, and the defaults in the Options table. Paths inside `dist/`, and types that are not exported from an entry point, are internal even if your editor shows them.

**A 1.x minor or patch will never:**
- remove or rename an export, method, option or DTO field (deprecated names stay until 2.0);
- make a parameter or option required, or narrow a type you pass in;
- widen a DTO field's type (for example make a defined field possibly `undefined`, or turn a `number` into a `string`);
- make a timing default more aggressive towards BGG (shorter throttle interval, shorter back-off, shorter timeout, more retry attempts), or turn a default feature on or off (throttle, timeout, entity decoding, User-Agent, cache);
- stop throwing `BggClientError` from an endpoint call, or change the meaning of an existing error `kind`;
- raise the minimum Node version (18), the output target (ES2020) or the minimum TypeScript version (4.9), or drop the CommonJS or ESM build.

**A 1.x minor may:**
- add exports, subpaths, options, methods (including on `client.<endpoint>` objects), endpoint properties on `BggClient`, and DTO fields (new DTO fields are always optional, `field?: T`);
- add members to open unions: the request literal types (`ThingType`, `HotType`, …), `BggErrorKind`, `BggParseError['reason']`, `bodyKind`, `BggAuthError['reason']`, and the `BggPollDto` variants. Always handle a `default` case when you `switch` over a value the library returns;
- accept wider input types;
- make timing defaults **gentler on BGG**: a longer throttle interval, longer retry back-off, a longer timeout. Each such change is listed in the CHANGELOG;
- follow a changed BGG cap (such as ids per `/thing` request) as a bug fix;
- move a key out of `extras` when it becomes a typed field (noted in the CHANGELOG);
- change error message text, the User-Agent string, retry jitter and log wording;
- fix a bug, even if code relied on the buggy result, when the result contradicted the documented types or behaviour.

**Not covered:**
- implementing the library's interfaces yourself (endpoint clients); the supported mocking seam is the `fetch` option;
- subclassing `BggClient`, `MemoryCache` or `IntervalLimiter`;
- `instanceof BggClient` across the ESM and CJS copies (error `instanceof` checks *are* supported across copies);
- anything BGG itself changes on the wire.

**Deprecation:** a name is deprecated with a JSDoc `@deprecated` tag that names its replacement, plus a CHANGELOG entry. It keeps working, without runtime warnings, for the rest of 1.x, and is removed in 2.0. The 2.0 upgrade guide lists every removal.

## Changelog

Every release, with migration notes, is in [CHANGELOG.md](CHANGELOG.md).

Contributing: `yarn install`, then `yarn typecheck`, `yarn test` and `yarn build` (which ends by verifying the `exports` map). Issues and pull requests are welcome at [github.com/krzysztof-fijolek/bgg-ts-client](https://github.com/krzysztof-fijolek/bgg-ts-client). Licensed under MIT.
