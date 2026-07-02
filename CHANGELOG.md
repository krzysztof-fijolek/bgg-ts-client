# Changelog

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
