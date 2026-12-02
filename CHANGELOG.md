# Changelog

## 0.4.0 — Connectivity & environments

Makes the client usable from a browser and from CDNs, and lets you point it at a
host of your choosing. No change to the default runtime behavior: omit the new
options and every request goes to exactly the same URL as in 0.3.

### Breaking changes

#### Deep imports are refused

`package.json` now declares a conditional `exports` map. The package exposes its
root entry and `./package.json`; nothing else. Paths such as
`bgg-ts-client/dist/esm/dto/concrete/BggThingDto` now fail with
`ERR_PACKAGE_PATH_NOT_EXPORTED`.

The documented API is exported from the root. The root barrel grew to cover what
previously required a deep import — `BggClientOptions`, `RetryOptions`,
`RetryPolicy`, `ResolvedRetryOptions`, `DEFAULT_RETRY_OPTIONS`, `QueryOptions`,
`ProgressResponseDto`, `PaginationRequestDto`, `BGG_API_BASE_URL`, `IFetcher`,
`IRequest` plus all eleven `I*Request` interfaces, and the literal unions they
use (`ThingType`, `FamilyType`, `ForumlistType`, `HotTypes`, `DomainTypes`,
`PlaysType`, `PlaysSubtype`, `GuildSortType`, `ParameterOneOrZero`, `Range`).

What is genuinely gone is the implementation: `TextFetcher`, `RetryingFetcher`,
`XmlResponseParser`, `GenericQueryBuilder`, `RequestPaginator`, the concrete
`Bgg*Client` classes and the DTO parsers were reachable through `dist/` in 0.3
and are not exported. They were never part of the documented surface, and
`BggClient`'s constructor is private, so there was no supported way to supply
them. `IFetcher` is exported because the `baseUrl` extension point below refers
to it.

```ts
// 0.3
import { IThingRequest } from 'bgg-ts-client/dist/esm/request';
// 0.4
import { IThingRequest } from 'bgg-ts-client';
```

#### `BggClient.Create` warns on conflicting options

`Create` has always returned a process-wide singleton and ignored the options of
every call after the first. It now emits a `console.warn` when those options
differ from the ones the singleton was built with, instead of silently dropping
them. Behavior is otherwise unchanged; it still returns the original instance and
does not throw.

#### `queryWithProgress` throws `BggClientError`

`query()` has always converted any failure into a `BggClientError` carrying the
original on `.cause`. `queryWithProgress()` did not, so it threw the underlying
`BggApiError` / `BggParseError` directly. Both paths now share one contract. Code
that caught a bare `BggApiError` from `queryWithProgress` must read `.cause`:

```ts
// 0.3
catch (e) { if (e instanceof BggApiError) console.error(e.statusCode); }
// 0.4
catch (e) { if (e instanceof BggClientError && e.cause instanceof BggApiError) console.error(e.cause.statusCode); }
```

### Added

- **`baseUrl` option.** Overrides the API host for every request. Defaults to
  `BGG_API_BASE_URL`. Trailing slashes are normalized away. Must be an absolute
  `http`/`https` URL; anything else throws when the client is constructed.

  ```ts
  const client = BggClient.CreateNew({ apiKey: 'KEY', baseUrl: 'https://proxy.example.com/bgg' });
  // GET https://proxy.example.com/bgg/thing?id=174430
  ```

- **`BggClient.CreateNew(options)`.** Builds an independent, non-singleton client.
  Use it for multiple hosts or API keys in one process, and to isolate clients
  between tests. `Create` keeps its singleton semantics.

- **`IFetcher.baseUrl`.** Optional readonly property on the fetcher contract.
  Custom fetchers may supply it; when absent, clients fall back to
  `BGG_API_BASE_URL`. Existing implementations continue to compile.

- **Browser entry point.** `src/index.browser.ts` previously exported only
  `BggClient` as a default export. It now re-exports the full named surface of the
  main entry, so bundlers resolving the `browser` condition see the same API. The
  default export is retained.

- **Default export on every condition.** `export { BggClient as default }` now
  lives in the main entry, not only the browser one, so
  `import BggClient from 'bgg-ts-client'` resolves identically under Node ESM,
  CommonJS and bundlers.

- **`IFetcher` exported from the root**, so the `baseUrl` extension point above is
  reachable now that deep imports are refused.

- **`yarn verify:exports`.** Verifies the built `dist/` against the `exports` map:
  every condition resolves, the CJS and ESM entries are both actually loaded,
  every `types` leaf matches the file it describes, the browser build mirrors the
  main entry, and no ESM file contains an unresolvable specifier. It runs as the
  last step of `yarn build`, so CI cannot publish a broken map.

- **`yarn typecheck`.** `tsc --noEmit` over `src`, wired into both workflows.

### Fixed

- **The package now resolves from Node ESM and from CDNs** (esm.sh, Skypack, Deno).
  `tsc` emits relative specifiers verbatim, so `dist/esm` shipped directory imports
  like `from './master'`. Bundlers tolerate those; Node's ESM resolver and CDN
  transpilers reject them with `ERR_UNSUPPORTED_DIR_IMPORT`, which is why the
  package could not be loaded from a CDN. A post-build step
  (`scripts/fix-esm-imports.js`) rewrites them to `./master/index.js`, and each
  build directory now declares its module type explicitly.

- **Types are re-exported with `export type`.** Only `BggClient`,
  `BGG_API_BASE_URL`, `DEFAULT_RETRY_OPTIONS` and the five error classes exist at
  runtime; the rest of the root barrel is type-only. Re-exporting them with value
  syntax compiled fine here but left consumers on `verbatimModuleSyntax` emitting
  a live import for a name `dist/esm/index.js` does not have
  (`SyntaxError: does not provide an export named 'ThingType'`).

- **The `browser` condition ships its own declarations.** It pointed at
  `dist/esm/index.d.ts`, which does not declare the default export the browser
  entry provides, so the documented `import BggClient from 'bgg-ts-client'` failed
  to typecheck without `esModuleInterop` — and silently mis-typechecked with it.

- **`queryWithProgress()` wraps failures in `BggClientError`.** It bypassed the
  wrapper `query()` has always used, so it leaked a bare `BggApiError` that the
  handler documented in the README rethrew as unhandled.

- **An invalid `baseUrl` fails fast.** `normalizeBaseUrl` rejects anything that is
  not an absolute `http`/`https` URL. A missing scheme previously constructed a
  working client whose every request failed inside the `networkError` retry
  bucket — roughly seven seconds of backoff ending in an error that never
  mentioned `baseUrl`.

- **Deterministic build.** `build:ts` compiled into temporary `cjs/`/`esm/`
  directories, copied them into `dist/`, and slept five seconds to let the copy
  settle; a verification run immediately after a completed build could still see
  an empty `dist/`. `tsc` now writes straight to `dist/cjs` and `dist/esm`, and
  the sleep is gone.

- **`scripts/fix-esm-imports.js` checks both build directories** before writing.
  It guarded only `dist/esm`, then stamped `dist/cjs/package.json` unguarded,
  failing with an unhandled `ENOENT` halfway through a partial build.

### Documentation

- README rewritten to be self-contained: a "Browser & CORS" section with working
  Cloudflare Worker and Express proxy examples, an endpoint reference table with
  return types, the full list of root exports, corrected error semantics
  (`BggTimeoutError` is thrown when the **queued** bucket exhausts, not the network
  bucket), and migration notes.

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
