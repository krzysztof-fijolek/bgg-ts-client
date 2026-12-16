# Changelog

## 1.0.0 — 2026-12-16

The first stable release. It ships every breaking change on the roadmap at once.
From here on, every 1.x release only adds things or fixes bugs: see "Stability
promise" in the README. The unreleased 0.4.0 work (connectivity and
environments) is folded into this release; no 0.4.0 was published.

The README's "Upgrading to 1.0" section shows every item below with before/after
code, plus a snippet that restores the 0.x defaults.

### Breaking changes

1. **Node ≥ 18 and native `fetch`.** `engines.node` is `>=18`, and the
   `isomorphic-unfetch` dependency is gone. The client calls `globalThis.fetch`,
   or the new `fetch` option.
   *Migration:* run on Node 18 or newer, or pass `fetch` (undici, node-fetch v3)
   where there is no global one.
2. **ES2020 output.** `dist/` uses `?.` and `??`.
   *Migration:* a bundler that targets older syntax must transpile
   `bgg-ts-client` (for example, add it to Babel's `include`).
3. **Deep imports are refused.** `package.json` declares an `exports` map that
   exposes the root entry and `./package.json` only, so
   `bgg-ts-client/dist/...` fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`. Every
   public type is exported from the root. The concrete fetchers, parsers,
   paginator and `Bgg*Client` classes are internal.
   *Migration:* `import type { IThingRequest } from 'bgg-ts-client'`.
4. **Removed from the root:** `IFetcher`, `DEFAULT_RETRY_OPTIONS`,
   `ResolvedRetryOptions`, `PaginationRequestDto`, `IRequest` and `Range`.
   *Migration:* use the `fetch` option instead of an `IFetcher`; `RetryOptions`
   for retry settings (the defaults are listed in the README); a concrete
   `I*Request` or `object` instead of `IRequest`; `number` instead of `Range`.
5. **`BggClient.Create` returns a new client on every call.** It used to return
   a process-wide singleton that ignored the options of every later call.
   *Migration:* create the client once in a module, export it and reuse it. The
   default throttle is shared per host, so extra clients do not multiply the
   request rate.
6. **Single-entity endpoints return one object.** `user`, `guild`, `forum`,
   `thread` and `forumlist` resolve to `Dto | undefined`. `thing` and `family`
   resolve to `Dto | undefined` for `id: number` and to `Dto[]` (request order,
   duplicates once) for `id: number[]`. Not found is `undefined`, or the id is
   left out of the array.
   *Migration:* drop the `[0]`, and check for `undefined`.
7. **`client.play` is now `client.plays`.**
   *Migration:* rename. `play` stays as a deprecated alias of the same object.
8. **New `queryWithProgress(request, options?, onProgress?)`.** `options` is
   `ProgressOptions` (`limit`, now optional, plus the per-call options). The
   mutable `progressHandler` property is removed. An error thrown by
   `onProgress` propagates unwrapped and stops paging. `forumlist` has no
   `queryWithProgress` (its `id` is one number).
   *Migration:* pass the handler as the third argument; call
   `forumlist.query` once per id.
9. **`queryWithProgress` rejects with `BggClientError`**, like `query`. It used
   to throw the bare `BggApiError` / `BggParseError`.
   *Migration:* read `err.kind` or `err.cause`.
10. **An invalid `baseUrl` throws `BggValidationError` at construction.** A query
    string, a fragment and userinfo (`user:pass@`) are now invalid too.
    *Migration:* pass a bare absolute `http(s)` URL; credentials go in `apiKey`.
11. **An HTML or plain-text 200 reply rejects** with `BggParseError`
    (`reason: 'non-xml'`, `kind 'non-xml'`). It used to resolve to empty results.
    *Migration:* handle `kind 'non-xml'` (a Cloudflare challenge, a maintenance
    page, a misrouted proxy).
12. **Text decoding is on by default.** HTML entities become characters, BGG's
    double-encoded `&amp;#10;` included, and XML-illegal control characters are
    stripped.
    *Migration:* delete your own decoding, or pass
    `parse: { decodeHtmlEntities: false }`.
13. **Throttling is on by default.** One `IntervalLimiter({ minIntervalMs: 500 })`
    is shared per `baseUrl` by every client in the process.
    *Migration:* nothing for most code; `throttle: false` opts out, and
    `throttle: <Limiter>` brings your own.
14. **A 30 000 ms per-attempt timeout by default.**
    *Migration:* `timeoutMs: 0` disables it.
15. **`/thing` is chunked at 20 ids** (was 50), BGG's published cap. The
    `queryWithProgress` page size is capped at the endpoint limit (thing 20,
    family 1), and `limit` defaults to it.
    *Migration:* none; a larger `limit` is capped.
16. **Structurally invalid requests reject with `BggValidationError`** before any
    HTTP call: a request that is not an object, a missing required field, an id
    that is not a positive safe integer, an id array on an endpoint that takes
    one id (`forumlist`, `forum`, `thread`, `guild`, `plays`), an empty id
    array, an empty or whitespace-only `query`/`name`/`username`, a `plays`
    request with neither `username` nor `id`, and a string with an unpaired
    UTF-16 surrogate. An empty non-id array (`type: []`) is dropped, like
    `undefined`.
    *Migration:* handle `kind 'validation'`.
17. **Auth errors.** On a BGG host, a call with no `apiKey` rejects with
    `kind 'auth'` (`BggAuthError`, `reason 'missing-token'`) before any network
    call. A 401 rejects with `BggAuthError` (`reason 'rejected'`) and a 403 with
    `BggBlockedError`; both extend `BggApiError` and have readable messages.
    *Migration:* set `apiKey` (client-wide or per call); switch on
    `kind 'auth'` / `'blocked'`.
18. **A transport failure arrives as `cause: BggNetworkError`**, not a raw
    `TypeError`. An unclassified error gets `kind 'unknown'` and is not retried.
    *Migration:* test `err.kind === 'network'`.
19. **`BggTimeoutError` is renamed `BggQueuedError`.** The old name is a
    deprecated alias of the same class; `name` is now `'BggQueuedError'`.
    *Migration:* use `BggQueuedError` or `kind 'queued-timeout'`; update any
    comparison of `err.name`.
20. **A `Retry-After` above `retry.maxRetryAfterMs`** (default 60 000) on a
    429/503 rejects at once with `BggRateLimitError` instead of sleeping.
    *Migration:* raise `retry.maxRetryAfterMs` if you want to wait longer.
21. **A `User-Agent: bgg-ts-client/<version>` header** is sent in server
    runtimes (Cloudflare Workers included), never from browsers or browser web
    workers.
    *Migration:* `userAgent: false` sends none; a string replaces it.
22. **Query values are URL-encoded** with `encodeURIComponent`; array elements
    are joined with a literal `,`.
    *Migration:* stop pre-encoding values, or they are encoded twice.
23. **Request type fixes.** `PlaysSubtype` is a real union (it accepted any
    string); search, hot and user requests have no `id`; collection requires
    `username` and its `id` widens to `number | number[]`; search `exact` is
    `0 | 1`.
    *Migration:* fix what the compiler now flags.
24. **DTO output fixes.** `guild.members` is `undefined` unless requested
    (`members: 1`); it used to report `count: 0`. A poll with an unknown `name`
    is left out of `polls` (its raw node is in `thing.extras['poll']`) instead of
    being mislabelled `language_dependence`.
    *Migration:* guard `guild.members`; read new poll kinds from `extras`.

The 25th item of the 1.0 plan is a documentation fix to 0.3.0: see the new
"`collection`, `plays` and `search` return one wrapper DTO" entry there.

### Added

- **Authentication rule.** `apiKey` is optional at construction and required at
  call time for BGG hosts (`boardgamegeek.com`, `rpggeek.com`,
  `videogamegeek.com`, `geekdo.com` and their subdomains). A proxy host may
  omit it, and then no `Authorization` header is sent, so a browser makes a
  plain GET with no CORS preflight. A blank `apiKey` throws at construction.
- **Per-call `RequestOptions`** as the second argument of every `query`:
  `apiKey`, `cookie`, `signal`, `timeoutMs`, `cache`.
- **Client options:** `baseUrl` (from the 0.4 work), `fetch`, `headers`,
  `userAgent`, `timeoutMs`, `signal`, `throttle`, `cache`, `parse`, and
  `retry.maxRetryAfterMs`. Option types (each retry bucket field, header names,
  timeouts up to the 2^31-1 ms timer limit) are validated at construction, and
  per-call options before any request
  (`BggValidationError`, `kind 'validation'`). A plain-`http` `baseUrl` to a
  non-loopback host logs a warning, once per `baseUrl`, when the client has an
  `apiKey` or `cookie`.
- **Opt-in response cache:** `CacheAdapter` (structurally compatible with
  unstorage's `Storage`), `MemoryCache` (LRU, `maxEntries` default 1000,
  `clear()`), `CacheOptions` (`adapter`, `ttlMs` default 1 h, `key`). Requests
  with a cookie are never cached; a hit costs no throttle slot and no retry.
  Reads honour abort; writes never delay the response.
- **Pluggable throttle:** `IntervalLimiter`, `Limiter` (an `acquire` that may
  resolve to a release function, plus an optional `pause` that the client calls
  before a 429/503 retry) and `ThrottleOptions`.
- **`iterate()` / `queryAll()`** on `plays` (100 per page), `guild` members (25)
  and `forum` threads (50), with `IterateOptions.maxPages`. A walk stops on a
  short page, once the reported total is reached, on an `undefined` page, or on
  a page identical to the previous one.
- **Error taxonomy.** `BggClientError` gains `kind`, `statusCode`, `retriable`,
  a cross-copy brand (`instanceof` holds across the ESM and CJS copies) and
  `BggClientError.is()`. New classes: `BggValidationError`, `BggAbortError`,
  `BggAuthError`, `BggBlockedError`, `BggQueuedError`,
  `BggRequestTimeoutError`, `BggNetworkError`. New members:
  `BggApiError.bodyPreview`, `BggRateLimitError.retryAfterMs`,
  `BggParseError.reason` / `bodyKind` / `bodyPreview`. New types
  `BggErrorKind`, `BggParseErrorReason`.
- **Endpoint interfaces** `EndpointClient`, `BatchEndpointClient` and
  `PagedEndpointClient`, which type `BggClient`'s properties.
- **Named DTOs** for formerly inline shapes: `BggGuildMemberDto`,
  `BggGuildMembersDto`, `BggUserListEntryDto`, `BggUserRankedEntryDto`.
  `BggFamilyDto.name` and `BggSearchItemDto.name` are typed `BggNameDto`.
- **`extras`** on the `collection`, `plays` and `search` wrapper DTOs.
- **Request types:** `IHotRequest`, `HotType`, `DomainType`; the collection
  rating filters accept any `number`; `wishlistpriority` is `1 | 2 | 3 | 4 | 5`.
- **Root exports:** `VERSION`, `ParseOptions`, `RequestOptions`,
  `ProgressOptions`, `IterateOptions`, `FetchLike`, `FetchResponseLike`.
- **Browser entry point** with the full named surface, and a default export
  under every condition (from the 0.4 work).
- **Tooling:** `yarn typecheck` (sources, scripts, type tests and the README
  snippets), `yarn verify:exports` (runs at the end of `yarn build`),
  `yarn verify:pack`, `yarn audit:bgg` (live checks against BGG), and a CI
  matrix of Node 18, 20, 22 and 24. Source maps ship with `inlineSources`.

### Fixed

- **Credentials never leak.** Tokens and cookies are masked in `bodyPreview` and
  in wrapped error messages. An `apiKey`, `cookie` or header value holding a
  line break or other control character is refused at construction (or per
  call) without echoing it. A 4xx error's message is `HTTP <status> from BGG`;
  the body is only in `bodyPreview`. A `baseUrl` error never quotes userinfo.
- **The `BggApiError` for an `<errors>` body carries the request URL** (it was
  `''`).
- **Credentials are masked in errors built from a 200 reply too.** A proxy that
  echoes the request in a 200 HTML, text, malformed-XML or `<errors>` reply no
  longer leaks the token or cookie into `bodyPreview` or the message.
- **A 200 XML reply with the wrong root element rejects.** An `<error>` or BGG's
  `<div class="messagebox error">` reply is `kind 'bgg-error'` (on `thread`
  and `guild` a root `<error>` still means not found); any other foreign root is
  `kind 'parse'`. It used to resolve to an empty result or `undefined`.
- **The cache stores only what the response parser accepted**, after the parse,
  so a cache miss no longer parses the body twice, and an error document behind
  a comment or doctype is no longer stored.
- **Unknown users.** BGG answers an unknown name with HTTP 404; `user.query`
  resolves to `undefined` for it.
- **DTO fields that were never filled.** The `suggested_playerage` and
  `language_dependence` polls kept one empty result instead of all of them;
  `thing.marketplace[].listdate` and `.link` and `collection.items[].comment`
  were always `undefined`.
- **`queryWithProgress` awaits an `async` `onProgress`.** A rejecting handler
  used to leave an unhandled rejection while paging went on; it now stops
  paging and rejects the call with the handler's error, unwrapped.
- **Duplicate ids are removed before chunking**, so 40 copies of one id make
  one request instead of two.
- **Empty values are `undefined`.** An empty element (for example a guild's
  blank `location` lines, or an empty `<description>`) gave `""`; a blank
  number gave `0`; a `0000-00-00 00:00:00` timestamp gave a date in 1899.
- **The package resolves from Node ESM and from CDNs** (esm.sh, Skypack, Deno).
  `dist/esm` used to ship directory imports such as `from './master'`, which
  Node's ESM resolver rejects with `ERR_UNSUPPORTED_DIR_IMPORT`. A post-build
  step rewrites them, and each build directory declares its module type.
- **Types are re-exported with `export type`**, so `verbatimModuleSyntax`
  consumers no longer emit a live import for a type-only name.
- **The `browser` condition ships its own declarations**, so
  `import BggClient from 'bgg-ts-client'` type-checks without `esModuleInterop`.
- **An invalid `baseUrl` fails fast** instead of failing every request inside
  the network retry bucket.
- **Deterministic build.** `tsc` writes straight to `dist/cjs` and `dist/esm`;
  the five-second sleep is gone, and `scripts/fix-esm-imports.js` checks both
  build directories before writing.

### Deprecated

Each keeps working, without runtime warnings, for all of 1.x and is removed in
2.0.

- `client.play` → `client.plays`
- `QueryOptions` → `ProgressOptions`
- `IHotItemsRequest` → `IHotRequest`
- `HotTypes` → `HotType`
- `DomainTypes` → `DomainType`
- `BggTimeoutError` → `BggQueuedError` (the same class)
- `BggRateLimitError.retryAfter` → `retryAfterMs`
- `BggParseError.rawData` → `bodyPreview`

### Removed

- Node 16 support, and the `isomorphic-unfetch` dependency.
- Root exports `IFetcher`, `DEFAULT_RETRY_OPTIONS`, `ResolvedRetryOptions`,
  `PaginationRequestDto`, `IRequest` and `Range`.
- The `Create` singleton.
- The `progressHandler` property, and `forumlist.queryWithProgress`.
- Everything under `dist/` as an import path.

## 0.3.0 — Reliability release

This release lands the v0.3 reliability work: typed retries, cookie auth, a rebuilt
DTO pipeline on `fast-xml-parser` v4, and corrected field types throughout. Several
DTO fields change shape; consumer code that read raw strings for dates or
`"0"`/`"1"` flags will need small updates.

### Breaking changes

#### `BggPlayDto` — meaning changed

In v0.2, `BggPlayDto` was the **wrapper** returned by `client.play.query(...)`
(`username`, `userid`, `total`, `page`, `plays: BggPlaysPlayDto[]`). In v0.3,
`BggPlayDto` is **one play**, and the wrapper is the new `BggPlaysDto` (plural).
Imports compile but have the wrong shape — re-type `BggPlayDto` references
that touched `.plays` / `.username` etc. as `BggPlaysDto`.

```ts
// v0.2
const r: BggPlayDto = await client.play.query({ username: 'aldie' });
r.plays.forEach(...)
// v0.3
const r: BggPlaysDto = await client.play.query({ username: 'aldie' });
r.plays.forEach(...)
```

`BggCollectionDto` and `BggSearchDto` keep their v0.2 meaning (the wrapper
around `.items`). What's new is that the per-item types are now exported at
top level (`BggCollectionItemDto`, `BggSearchItemDto`, `BggPlayDto`) instead
of being hidden under `src/dto/concrete/subdto/`.

#### `collection`, `plays` and `search` return one wrapper DTO

*(Added to this entry in 1.0.0; the change shipped in 0.3.0 but was not listed.)*

In v0.2 these three endpoints resolved to an **array** of wrappers. In v0.3 each
resolves to **one** wrapper: `BggCollectionDto` (items on `.items`),
`BggPlaysDto` (plays on `.plays`) and `BggSearchDto` (results on `.items`).
Drop the `[0]`:

```ts
// v0.2
const [collection] = await client.collection.query({ username: 'aldie' });
collection.items.forEach(...)
// v0.3
const collection = await client.collection.query({ username: 'aldie' });
collection.items.forEach(...)
```

#### Sub-DTO renames

v0.2's per-item types lived under `src/dto/concrete/subdto/` with verbose
names. v0.3 retires that folder; the replacements are exported from the
package root:

| v0.2 (subdto/) | v0.3 (top-level) |
|---|---|
| `BggCollectionItemDto` | `BggCollectionItemDto` |
| `BggCollectionItemStatusDto` | `BggCollectionStatusDto` |
| `BggCollectionItemStatsDto` | `BggCollectionStatsDto` |
| `BggPlaysPlayDto` | `BggPlayDto` *(see meaning-change note above)* |
| `BggPlaysPlayPlayerDto` | `BggPlayPlayerDto` |
| `BggSearchItemDto` | `BggSearchItemDto` |
| `BggForumlistForumDto` | `BggForumDescriptorDto` |
| `BggGuildMemeberDto` *(typo)* | nested inside `BggGuildDto` |
| `BggThingMarketlistingsDto` | `BggMarketplaceItemDto` *(and `BggThingDto.marketplacelistings` → `marketplace`)* |

#### Errors

- New error subclasses thrown when retry buckets exhaust:
  - `BggTimeoutError` — extends `BggApiError`. Thrown after the `networkError`
    bucket exhausts on connect/timeout failures (previously: a generic
    `BggApiError` or wrapped fetch error).
  - `BggRateLimitError` — extends `BggApiError`. Thrown after the `rateLimited`
    bucket exhausts on HTTP 429.
- `instanceof BggApiError` still matches both subclasses; existing checks keep
  working.

#### DTO field types — coercions

Fields that BGG returns as strings or `"0"`/`"1"` flags are now parsed into
proper TypeScript types:

Type names below refer to the current shapes. Some types that previously lived
in their own files are now nested interfaces in the parent endpoint DTO file —
e.g. `BggCollectionStatusDto` lives in `BggCollectionDto.ts`. See "DTO removals"
below.

| DTO | Field | Was | Now |
|---|---|---|---|
| `BggThingDto` | `name` (single) | `string` | replaced by `names: BggNameDto[]` (each with `type: 'primary' \| 'alternate'`, `sortindex`, `value`). `alternateNames: string[]` is preserved and is now derived from `names`. |
| `BggThingDto` | `pollSummary` | `any` | `BggPollSummaryDto[] \| undefined` |
| `BggThingDto` | `statistics` | `BggStatisticsPaginatedDto` (`statistics.ratings.average`, `statistics.ratings.averageweight`, `statistics.ratings.ranks`, …) | **flattened** to `BggThingStatsDto \| undefined`. The `.ratings` layer is gone — read `statistics.average`, `statistics.averageweight`, `statistics.ranks` directly. |
| `BggThingDto` | `marketplacelistings` → `marketplace` | `BggThingMarketlistingsDto[]` | **renamed** to `marketplace: BggMarketplaceItemDto[] \| undefined` |
| `BggThingDto` | `videos` | `BggThingVideoPaginatedDto` (paginated wrapper) | `BggVideoDto[] \| undefined` |
| `BggThingDto` | `comments` | `BggThingCommentPaginatedDto` | `BggThingCommentsDto \| undefined` (same `{ totalitems, page, items }` shape, renamed type) |
| `BggThingDto` | `polls` | `BggPollDto[]` where `BggPollResultDto` = `{ numplayers, resultItemList: [{ level, value, numvotes }] }` | `BggPollDto[]` is now a **discriminated union on `name`** (`suggested_numplayers` \| `suggested_playerage` \| `language_dependence`), `totalvotes` is `number`, and `results` is typed per poll. **`resultItemList` is removed** — read `results` directly. |
| `BggCollectionStatusDto` (was `BggCollectionItemStatusDto`) | `own`, `prevowned`, `fortrade`, `want`, `wanttoplay`, `wanttobuy`, `wishlist`, `preordered` | `"0"` / `"1"` string | `boolean \| undefined` |
| `BggCollectionStatusDto` | `lastmodified` | `string` | `Date \| undefined` |
| `BggPlayDto` | `date` | `string` | `Date \| undefined` (ISO) |
| `BggPlayDto` | `incomplete`, `nowinstats` | `number` / `string` | `boolean \| undefined` |
| `BggPlayPlayerDto` (was `BggPlaysPlayPlayerDto`) | `new`, `win` | unknown | `boolean \| undefined` |
| `BggPlayPlayerDto` | `rating` | unknown | `number \| undefined` |
| `BggPlayPlayerDto` | `score` | unknown | `string \| undefined` (BGG returns free-form text) |
| `BggForumDescriptorDto` (was `BggForumlistForumDto`, nested in `BggForumlistDto`) | `lastpostdate` | `string` | `Date \| undefined` (RFC 2822) |
| `BggForumDescriptorDto` | `noposting` | unknown | `boolean \| undefined` |
| `BggForumDto` | `lastpostdate` | `string` | `Date \| undefined` |
| `BggForumThreadDto` (now nested in `BggForumDto`) | `postdate`, `lastpostdate` | `string` | `Date \| undefined` |
| `BggGuildDto` | `created` | `string` | `Date \| undefined` (RFC 2822) |
| `BggUserDto` | `lastlogin` | `string` | `Date \| undefined` |
| `BggLinkDto` | `inbound` | not exposed | `boolean \| undefined` |

The BGG "never" sentinel — `"Thu, 01 Jan 1970 00:00:00 +0000"` — is preserved as
`new Date(0)`, not normalized away.

#### DTO removals

- `src/dto/concrete/subdto/` and `src/dto/concrete/paginated/` directories were
  removed. Their contents were jackson-js-decorated relics; the active
  endpoint DTOs are plain TS interfaces with inline types. If you imported any
  of these symbols (e.g. `BggThingMarketlistingsDto`,
  `BggStatisticsPaginatedDto`), import the corresponding fields from the
  endpoint DTO instead.
- `BggArticleDto`, `BggForumlistForumDto`, `BggForumThreadDto`,
  `BggGuildMemberDto`/`BggGuildMemeberDto` were removed as standalone files.
  Their shapes now live as nested interfaces inside the relevant endpoint DTO.
- `IDtoParser` no longer exposes `jsonToDto` or a `parser` field. Use
  `parse(parsedXml)` (synchronous) instead. The high-level `BggClient` API is
  unchanged.

### New

- **`BggClientOptions.cookie`** — optional session cookie sent on every request.
  Required to read private collections (`showprivate=1`). See README "Cookie
  auth".
- **`BggClientOptions.retry`** — typed retry policy with four buckets
  (`queued`, `rateLimited`, `serverError`, `networkError`). Each bucket has its
  own `baseDelayMs` / `maxDelayMs` / `maxAttempts`; partial overrides merge
  with the defaults. See README "Retry policy".
- **`extras: Record<string, unknown>`** on every endpoint DTO. When BGG adds a
  new XML attribute or child element that's not in the typed schema, it lands
  here verbatim instead of being silently dropped.
- **`BggLinkDto.inbound: boolean | undefined`** — exposes the `inbound="true"`
  flag that BGG sets on reverse links.
- **Expanded public exports.** The package root now re-exports the new error
  subclasses (`BggTimeoutError`, `BggRateLimitError`) and **all endpoint DTOs
  together with their nested sub-DTOs**:
  - Thing: `BggThingDto`, `BggNameDto`, `BggLinkDto`, `BggPollDto`,
    `BggPollSummaryDto`, `BggThingRankDto`, `BggThingStatsDto`,
    `BggThingVersionDto`, `BggVideoDto`, `BggCommentDto`, `BggThingCommentsDto`,
    `BggMarketplaceItemDto`.
  - Collection: `BggCollectionDto` (wrapper), `BggCollectionItemDto`,
    `BggCollectionStatusDto`, `BggCollectionStatsDto`.
  - Forums/threads: `BggForumlistDto`, `BggForumDescriptorDto`, `BggForumDto`,
    `BggForumThreadDto`, `BggThreadDto`, `BggThreadArticleDto`.
  - Plays: `BggPlaysDto` (wrapper), `BggPlayDto`, `BggPlayPlayerDto`.
  - Search: `BggSearchDto` (wrapper), `BggSearchItemDto`.
  - Other endpoints: `BggFamilyDto`, `BggUserDto`, `BggGuildDto`, `BggHotDto`.
- **`BggThingDto.versions: BggThingVersionDto[] | undefined`** — parsed when the
  `<versions>` child is present on a Thing response (e.g. when requested with
  `versions=1`). Each entry includes typed scalar fields (`yearpublished`,
  `width`, `length`, `depth`, `weight`, `productcode`, `name`, `image`,
  `thumbnail`) plus `links: BggLinkDto[]` and `extras`.
- **Restored fields on `BggCollectionItemDto`** that were inadvertently dropped
  in the v0.3 rewrite: `originalname`, `wishlistcomment`, `wantpartslist`,
  `haspartslist`, `conditiontext`, and `version: BggThingVersionDto[] | undefined`.
- **Restored fields on `BggCollectionStatsDto.rating`**: `stddev`, `median`, and
  `ranks: BggThingRankDto[]` (parsed from `<ranks><rank …/></ranks>` under the
  collection stats `<rating>` element).

### Internal

- `jackson-js` removed entirely. The `build:reflection` build step is gone.
- `fast-xml-parser` bumped from `^3.18` to `^4.5`. Numeric character references
  in `<description>` are now decoded by the parser (`processEntities: true`).
- All 11 endpoint parsers rewritten on a shared `BaseDtoParser` template.
  Per-parser unit tests under `test/unit/dtoparser/Bgg*DtoParser.test.ts`.
- `IBggDto` constraint relaxed to a marker interface (Collection items have
  `objectid`/`collid`, not `id`).
