![GitHub release (latest by date)](https://img.shields.io/github/v/release/krzysztof-fijolek/bgg-ts-client?color=4ea8ff&style=for-the-badge)

# bgg-ts-client

A fully typed TypeScript client for the official [BoardGameGeek XML API v2](https://boardgamegeek.com/wiki/page/BGG_XML_API2), with automatic retries, structured errors, and first-class browser support.

> This project began as a fork of [boardgamegeekclient](https://github.com/LearningProcesss/boardgamegeekjsclient) by [learningprocesss](https://github.com/LearningProcesss). It is now developed and maintained independently.

- **Typed end to end** — every request parameter and every response field.
- **All 11 endpoints** — thing, family, forumlist, forum, thread, user, guild, play, collection, search, hot.
- **Resilient** — automatic retry with backoff for BGG's queueing (202), rate limits (429/503), server errors, and network failures.
- **Structured errors** — a typed error hierarchy instead of opaque strings.
- **Runs anywhere** — Node (CJS + ESM), bundlers, and browsers via a proxy.
- **Survives schema drift** — unknown XML attributes land in `extras` instead of throwing.

![](docs/thing.gif)

---

## Table of contents

- [Install](#install)
- [Prerequisites: an API key](#prerequisites-an-api-key)
- [Quick start](#quick-start)
- [Creating a client](#creating-a-client)
  - [Options](#options)
  - [`Create` vs `CreateNew`](#create-vs-createnew)
  - [Custom host (`baseUrl`)](#custom-host-baseurl)
  - [Cookie auth (private collections)](#cookie-auth-private-collections)
- [Browser & CORS](#browser--cors)
- [Endpoints](#endpoints)
- [Pagination and progress](#pagination-and-progress)
- [Retry policy](#retry-policy)
- [Errors](#errors)
- [Field types and `extras`](#field-types-and-extras)
- [Importing](#importing)
- [Migrating](#migrating)
- [Contributing](#contributing)
- [License](#license)

---

## Install

```bash
npm install bgg-ts-client
# or
yarn add bgg-ts-client
# or
pnpm add bgg-ts-client
```

Requires Node 16 or newer. Ships CommonJS, ESM, and TypeScript declarations.

## Prerequisites: an API key

Since Fall 2025, BoardGameGeek requires **every** XML API request to be authorized. Register your application and obtain a token at **https://boardgamegeek.com/applications**.

`BggClient.Create` throws if you omit it.

## Quick start

```ts
import { BggClient, BggThingDto } from 'bgg-ts-client';

const client = BggClient.Create({ apiKey: process.env.BGG_API_KEY! });

const things: BggThingDto[] = await client.thing.query({
  id: 174430,
  stats: 1,
  type: 'boardgame',
});

console.log(things[0].names.find((n) => n.type === 'primary')?.value);
console.log(things[0].statistics?.averageweight);
```

## Creating a client

### Options

```ts
const client = BggClient.Create({
  apiKey: 'YOUR_API_KEY',   // required
  cookie: 'SessionID=...',  // optional — for private collection data
  baseUrl: 'https://...',   // optional — override the API host (e.g. a proxy)
  retry: { /* ... */ },     // optional — see Retry policy
});
```

| Option | Type | Default | Purpose |
|---|---|---|---|
| `apiKey` | `string` | — (required) | Sent as `Authorization: Bearer <apiKey>`. |
| `cookie` | `string` | none | Sent as a `Cookie` header. Needed for private collections. |
| `baseUrl` | `string` | `https://boardgamegeek.com/xmlapi2` | API host. Point at a proxy for browser use. Trailing slashes are ignored. |
| `retry` | `RetryOptions` | see [Retry policy](#retry-policy) | Per-bucket retry overrides. Omitted keys keep their defaults. |

### `Create` vs `CreateNew`

`BggClient.Create()` returns a **process-wide singleton**. The first call builds it; later calls return that same instance and **ignore the options you pass**. If those options differ from the ones the singleton was built with, the client logs a warning telling you so — it does not throw, and it does not reconfigure itself.

```ts
const a = BggClient.Create({ apiKey: 'KEY' });
const b = BggClient.Create({ apiKey: 'KEY', baseUrl: 'https://proxy.example.com' });
// a === b, still pointing at boardgamegeek.com, and a warning was logged.
```

When you genuinely need more than one configuration in a single process — a proxy and BGG directly, two API keys, isolated clients per test — use **`BggClient.CreateNew()`**. It validates the same options, returns a fresh independent instance every call, and never touches the singleton.

```ts
const direct  = BggClient.CreateNew({ apiKey: 'KEY' });
const proxied = BggClient.CreateNew({ apiKey: 'KEY', baseUrl: 'https://proxy.example.com/bgg' });
// direct !== proxied, and each keeps its own host.
```

### Custom host (`baseUrl`)

Every request is built as `` `${baseUrl}/${endpoint}?${query}` ``. Override `baseUrl` to route requests through a proxy you control, or to target an alternate host:

```ts
const client = BggClient.CreateNew({
  apiKey: 'YOUR_API_KEY',
  baseUrl: 'https://proxy.example.com/bgg',
});

await client.thing.query({ id: 174430 });
// GET https://proxy.example.com/bgg/thing?id=174430
```

Omitting `baseUrl` reproduces the default URLs exactly. Trailing slashes are stripped, so `https://host/bgg/` and `https://host/bgg` behave identically.

`baseUrl` must be an absolute `http`/`https` URL, and is validated when the client is built rather than on the first request — a missing scheme (`localhost:3000/bgg`) throws immediately instead of failing several seconds later inside the `networkError` retry bucket.

## Browser & CORS

**BoardGameGeek serves no CORS headers.** A browser therefore cannot call the XML API directly — the request is blocked by the browser, not by this library, and no client-side change can fix it. Your API key would also be exposed to anyone who opened DevTools.

The supported pattern is a **thin proxy that you own**: it forwards requests to BGG, attaches your API key server-side, and adds the CORS headers the browser demands. Then point `baseUrl` at it.

```ts
// In the browser. The apiKey here is a placeholder — the proxy attaches the real one.
const client = BggClient.CreateNew({
  apiKey: 'browser',
  baseUrl: 'https://bgg-proxy.example.workers.dev',
});

const hot = await client.hot.query({ type: 'boardgame' });
```

Because the client sends an `Authorization` header, browsers issue a **CORS preflight** (`OPTIONS`) first. Your proxy must answer it, or every request fails before it is even sent.

### Cloudflare Worker proxy

```js
const BGG = 'https://boardgamegeek.com/xmlapi2';
const ALLOWED_ORIGIN = 'https://your-app.example.com'; // avoid '*' in production

const corsHeaders = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    const upstream = await fetch(`${BGG}${url.pathname}${url.search}`, {
      // Attach the real token here; never ship it to the browser.
      headers: { Authorization: `Bearer ${env.BGG_API_KEY}` },
    });

    const response = new Response(upstream.body, upstream);
    for (const [key, value] of Object.entries(corsHeaders)) {
      response.headers.set(key, value);
    }
    return response;
  },
};
```

### Express proxy

```js
import express from 'express';

const BGG = 'https://boardgamegeek.com/xmlapi2';
const app = express();

app.use('/bgg', async (req, res) => {
  res.set({
    'Access-Control-Allow-Origin': 'https://your-app.example.com',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
  });
  if (req.method === 'OPTIONS') return res.sendStatus(204);

  const upstream = await fetch(`${BGG}${req.path}${req._parsedUrl.search ?? ''}`, {
    headers: { Authorization: `Bearer ${process.env.BGG_API_KEY}` },
  });

  res.status(upstream.status).type('application/xml').send(await upstream.text());
});

app.listen(3000);
// Client-side: baseUrl: 'http://localhost:3000/bgg'
```

Note that **cookie auth is effectively Node-only** for the same reason: browsers will not attach cross-origin cookies for `boardgamegeek.com`. Terminate cookie-authenticated calls at your proxy.

## Endpoints

Call an endpoint through its client property. Every client exposes `query(request)`. The three that accept multiple ids also expose `queryWithProgress(...)` — see [Pagination and progress](#pagination-and-progress).

| Client | Returns | Multi-id | Notes |
|---|---|---|---|
| `client.thing` | `BggThingDto[]` | yes (50/req) | Board games, expansions, accessories, RPG items, video games. |
| `client.family` | `BggFamilyDto[]` | yes (1/req) | Board game and RPG families. |
| `client.forumlist` | `BggForumlistDto[]` | yes (50/req) | Forums attached to a thing or family. |
| `client.forum` | `BggForumDto[]` | no | A single forum's thread list. |
| `client.thread` | `BggThreadDto[]` | no | A single thread's articles. |
| `client.user` | `BggUserDto[]` | no | Public profile by username. |
| `client.guild` | `BggGuildDto[]` | no | A single guild, optionally with members. |
| `client.play` | `BggPlaysDto` | no | Wrapper; plays live on `.plays`. |
| `client.collection` | `BggCollectionDto` | no | Wrapper; items live on `.items`. |
| `client.search` | `BggSearchDto` | no | Wrapper; results live on `.items`. |
| `client.hot` | `BggHotDto[]` | no | The current hotness list. |

### thing

```ts
const things = await client.thing.query({
  id: [174430, 35421],
  type: 'boardgame',
  stats: 1,
  videos: 1,
  comments: 1,
  marketplace: 1,
  versions: 1,
});

const gloomhaven = things[0];
gloomhaven.names.filter((n) => n.type === 'primary');
gloomhaven.statistics?.average;        // rating
gloomhaven.statistics?.averageweight;  // complexity
gloomhaven.statistics?.ranks;
```

### family

```ts
const families = await client.family.query({ id: 8374 });
```

### forumlist

```ts
const forumlists = await client.forumlist.query({ id: 227002, type: 'thing' });
```

### forum

```ts
const forums = await client.forum.query({ id: 19, page: 3 });
const threads = forums[0].threads;
```

### thread

```ts
const threads = await client.thread.query({
  id: 1082079,
  count: 15,
  minarticledate: '2021-01-03',
});
```

### user

```ts
const users = await client.user.query({ name: 'mattiabanned', hot: 1, top: 1 });
```

### guild

```ts
const guilds = await client.guild.query({ id: 1303, members: 1, sort: 'date', page: 1 });
```

### play

```ts
const response = await client.play.query({ username: 'mattiabanned' });
// wrapper metadata: username, userid, total, page, termsofuse
for (const play of response.plays) {
  console.log(play.date, play.players.length);
}
```

### collection

```ts
const response = await client.collection.query({
  username: 'mattiabanned',
  stats: 1,
  own: 1,
});
// wrapper metadata: totalitems, pubdate, termsofuse
for (const item of response.items) {
  console.log(item.name, item.status.own, item.status.lastmodified);
}
```

BGG queues large collection requests and answers HTTP 202 until the data is ready; the client retries transparently (the `queued` bucket) until it gets a response.

### search

```ts
const response = await client.search.query({
  query: 'gloomhaven',
  type: 'boardgame',
  exact: 1,
});
console.log(response.total, response.items);
```

### hot

```ts
const hot = await client.hot.query({ type: 'boardgame' });
```

## Pagination and progress

`thing`, `family`, and `forumlist` accept an array of ids. When you pass more ids than BGG allows per request, `query()` splits them into pages, fetches them **sequentially** (parallel fan-out reliably trips BGG's rate limiter), and returns the concatenated result. You do not need to do anything.

To observe that progress, use `queryWithProgress()`. It resolves to `void` and reports each page through a handler:

```ts
await client.thing.queryWithProgress(
  { id: [250621, 257668, 226255 /* … */], stats: 1, type: 'boardgame' },
  { limit: 10 },                       // ids per request
  ({ current, total, data }) => {
    console.log(`page ${current}/${total}`, data.length);
  },
);
```

The handler may also be registered on the client instead of passed per call:

```ts
client.thing.progressHandler = ({ current, total }) => console.log(current, total);
await client.thing.queryWithProgress({ id: [/* … */] }, { limit: 10 });
```

## Retry policy

Transient failures are retried automatically. Four independent buckets cover the ways BGG fails:

| Bucket | Triggers on | `baseDelayMs` | `maxDelayMs` | `maxAttempts` |
|---|---|---|---|---|
| `queued` | HTTP 202 (BGG is building your collection) | 2000 | 30000 | 8 |
| `rateLimited` | HTTP 429, HTTP 503 | 2000 | 30000 | 5 |
| `serverError` | other HTTP 5xx | 1000 | 10000 | 3 |
| `networkError` | connect / DNS / timeout | 1000 | 10000 | 3 |

Each retry waits `min(baseDelayMs * 2^attempt, maxDelayMs)` plus ±25% jitter. A `Retry-After` header, when larger, wins. Override any subset:

```ts
const client = BggClient.Create({
  apiKey: 'YOUR_API_KEY',
  retry: { rateLimited: { maxAttempts: 8, maxDelayMs: 60_000 } },
});
```

Non-retryable HTTP responses (4xx other than 429) fail immediately. When a bucket exhausts, a typed error is thrown.

## Errors

Everything thrown out of `query()` **and `queryWithProgress()`** is a **`BggClientError`** carrying the `endpoint` name and a `cause`. Inspect the cause to tell failures apart.

The five classes are siblings, not a chain: `BggClientError` is the envelope, and the specific error is always on `.cause`. Do not test the thrown value with `instanceof BggApiError` — test `error.cause`.

| Class | Extends | Thrown when | Carries |
|---|---|---|---|
| `BggClientError` | `Error` | any failure inside `query()` / `queryWithProgress()` | `endpoint`, `cause` |
| `BggApiError` | `Error` | HTTP error from BGG | `statusCode`, `url` |
| `BggRateLimitError` | `BggApiError` | `rateLimited` retries exhausted | `retryAfter` (ms), `attempts` |
| `BggTimeoutError` | `BggApiError` | `queued` retries exhausted | `attempts` |
| `BggParseError` | `Error` | XML or DTO parsing failed | `rawData` (≤500 chars) |

Because the two specific errors extend `BggApiError`, a single `instanceof BggApiError` check still catches them.

```ts
import {
  BggClient, BggClientError, BggApiError,
  BggRateLimitError, BggTimeoutError, BggParseError,
} from 'bgg-ts-client';

try {
  await client.thing.query({ id: 174430 });
} catch (error) {
  if (!(error instanceof BggClientError)) throw error;

  console.error(`endpoint: ${error.endpoint}`);

  if (error.cause instanceof BggRateLimitError) {
    console.error('Rate limited; back off further.', error.cause.retryAfter);
  } else if (error.cause instanceof BggTimeoutError) {
    console.error('BGG kept queueing the request.', error.cause.attempts);
  } else if (error.cause instanceof BggApiError) {
    console.error(error.cause.statusCode, error.cause.url);
  } else if (error.cause instanceof BggParseError) {
    console.error(error.cause.rawData);
  }
}
```

## Field types and `extras`

BGG's XML is stringly typed. This client converts to real TypeScript types wherever the wire format is unambiguous:

- `"0"` / `"1"` and `"yes"` / `"no"` become `boolean`.
- Date strings become `Date` (`play.date`, `status.lastmodified`, `forum.lastpostdate`, `guild.created`, `user.lastlogin`, …). BGG's "never" sentinel is preserved as `new Date(0)` rather than normalized away.
- Numeric attributes become `number`.
- Missing or malformed values become `undefined`, never `""`.

Guard optional scalars under `strictNullChecks`.

Every DTO also carries **`extras: Record<string, unknown>`**. When BGG adds an XML attribute the typed schema does not model yet, it lands there verbatim instead of throwing. You can read new fields immediately, without waiting for a release.

```ts
const [thing] = await client.thing.query({ id: 174430 });
const unmodelled = thing.extras['someNewAttribute'];
```

## Importing

Everything public is exported from the package root. **Deep imports are not supported** — `package.json` declares a strict `exports` map, so paths like `bgg-ts-client/dist/esm/...` are refused by Node. If you need a type, it is at the root:

Only five names exist at runtime — `BggClient`, `BGG_API_BASE_URL`, `DEFAULT_RETRY_OPTIONS` and the error classes. Everything else is a type, so import it with `import type`. That matters under `verbatimModuleSyntax`, where the compiler does not elide a plain `import` and the ESM entry has no such export to give it.

```ts
// Values.
import {
  BggClient,
  BGG_API_BASE_URL,
  DEFAULT_RETRY_OPTIONS,
  BggClientError, BggApiError, BggParseError, BggTimeoutError, BggRateLimitError,
} from 'bgg-ts-client';

// Types.
import type {
  // options
  BggClientOptions, RetryOptions, RetryPolicy, ResolvedRetryOptions,
  QueryOptions, ProgressResponseDto, PaginationRequestDto,

  // transport contract
  IFetcher,

  // requests
  IRequest, IThingRequest, IFamilyRequest, IForumlistRequest, IForumRequest,
  IThreadRequest, IUserRequest, IGuildRequest, IPlaysRequest, ICollectionRequest,
  ISearchRequest, IHotItemsRequest,

  // request literal unions
  ThingType, FamilyType, ForumlistType, HotTypes, DomainTypes,
  PlaysType, PlaysSubtype, GuildSortType, ParameterOneOrZero, Range,

  // DTOs
  BggThingDto, BggFamilyDto, BggForumlistDto, BggForumDto, BggThreadDto,
  BggUserDto, BggGuildDto, BggPlaysDto, BggCollectionDto, BggSearchDto, BggHotDto,
  // …and their nested types
} from 'bgg-ts-client';
```

CommonJS works the same way:

```js
const { BggClient } = require('bgg-ts-client');
```

`BggClient` is also the default export, under every resolution condition — Node ESM, CommonJS and the `browser` condition alike:

```js
import BggClient from 'bgg-ts-client';
```

## Migrating

### 0.3 → 0.4

- **Deep imports are now refused.** The new `exports` map restricts the package to its root entry (and `./package.json`). Anything previously reached via `bgg-ts-client/dist/...` is now exported from the root — see [Importing](#importing). This also fixes resolution from CDNs such as esm.sh, Skypack and Deno, which could not load the package before.
- **Types are re-exported as types.** Only `BggClient`, `BGG_API_BASE_URL`, `DEFAULT_RETRY_OPTIONS` and the error classes exist at runtime. Import the rest with `import type`, or `verbatimModuleSyntax` will emit a live import for a name the ESM entry does not have.
- **`queryWithProgress()` now wraps its failures in `BggClientError`**, matching `query()`. It previously leaked the underlying `BggApiError`, which the documented handler rethrew.
- **An invalid `baseUrl` throws at construction** instead of failing on the first request.
- **New:** `baseUrl` option, `BggClient.CreateNew()`, a browser entry point that exposes the full API surface, a default export under every condition, and `IFetcher` exported from the root.
- Re-calling `BggClient.Create()` with different options now logs a warning. It has always ignored them; now it says so.

### 0.2 → 0.3

0.3 was a large internal rewrite. The high-level API (`.query()` / `.queryWithProgress()`) did not change, but imports, DTO names, and several field shapes did. `CHANGELOG.md` carries the full before/after tables; the headlines:

- Per-item DTOs moved to the package root; the internal `dto/concrete/subdto/` and `dto/concrete/paginated/` folders were removed.
- `BggPlayDto` now means **a single play**; the wrapper is `BggPlaysDto`.
- `BggThingDto.name` removed in favour of `names: BggNameDto[]`; `statistics` flattened (`statistics.average`, not `statistics.ratings.average`); `marketplacelistings` renamed to `marketplace`; `polls` became a discriminated union.
- Renames: `BggCollectionItemStatusDto` → `BggCollectionStatusDto`, `BggCollectionItemStatsDto` → `BggCollectionStatsDto`, `BggForumlistForumDto` → `BggForumDescriptorDto`, `BggThingMarketlistingsDto` → `BggMarketplaceItemDto`.
- `jackson-js` removed; `fast-xml-parser` bumped to `^4.5`.
- Strings coerced to `boolean` / `Date` / `number`; previously-required scalars are now optional.

## Contributing

```bash
yarn install
yarn typecheck         # tsc --noEmit over src
yarn test              # unit tests
yarn build             # dual CJS + ESM build; ends by verifying the exports map
yarn verify:exports    # the same check on its own, against an existing dist
```

Issues and pull requests are welcome at [github.com/krzysztof-fijolek/bgg-ts-client](https://github.com/krzysztof-fijolek/bgg-ts-client).

## License

MIT
