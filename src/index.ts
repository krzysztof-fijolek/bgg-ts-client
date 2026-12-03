// Public API. Everything a consumer needs is reachable from this entry point;
// the `exports` map in package.json deliberately forbids deep imports into dist.
//
// Types are re-exported with `export type` on purpose: they have no runtime
// representation, so a consumer compiling with `verbatimModuleSyntax` (or any
// bundler that does not elide type imports) would otherwise emit a live import
// for a name that does not exist in dist/esm/index.js.

export { BggClient } from "./master";

// Default export, so `import BggClient from 'bgg-ts-client'` resolves the same
// way under every condition. The browser entry used to be the only one that
// offered it, which broke as soon as the same source was built for Node ESM.
export { BggClient as default } from "./master";

export { BGG_API_BASE_URL } from "./constants";

export {
  BggClientError,
  BggApiError,
  BggParseError,
  BggTimeoutError,
  BggRateLimitError,
  BggAuthError,
  BggBlockedError,
  BggQueuedError,
  BggRequestTimeoutError,
  BggNetworkError,
  BggValidationError,
  BggAbortError,
} from "./errors";
export type { BggErrorKind, BggParseErrorReason } from "./errors";

// Options accepted by BggClient.Create.
export type { BggClientOptions } from "./client/dto/BggClientOptions";
export type { QueryOptions, PaginationRequestDto, ProgressResponseDto, RequestOptions, ProgressOptions } from "./client/dto";

// Public endpoint interfaces that type BggClient's properties.
export type { EndpointClient, BatchEndpointClient, PagedEndpointClient } from "./client/interface";

// Retry policy configuration.
export { DEFAULT_RETRY_OPTIONS } from "./fetcher";
export type { RetryOptions, RetryPolicy, ResolvedRetryOptions } from "./fetcher";

// Throttle configuration: the `throttle` option, or a Limiter to share.
export { IntervalLimiter } from "./fetcher";
export type { Limiter, ThrottleOptions } from "./fetcher";

// Cache configuration: the `cache` option, or an adapter such as an unstorage Storage.
export { MemoryCache } from "./cache";
export type { CacheAdapter, CacheOptions } from "./cache";

// Transport contract. Exported so the `baseUrl` extension point documented in
// the changelog is actually reachable now that deep imports are refused.
export type { IFetcher } from "./fetcher";
// The `fetch` option's signature.
export type { FetchLike, FetchResponseLike } from "./fetcher";

// Request shapes, one per endpoint.
export type {
  IRequest,
  IThingRequest,
  IFamilyRequest,
  IForumlistRequest,
  IForumRequest,
  IThreadRequest,
  IUserRequest,
  IGuildRequest,
  IPlaysRequest,
  ICollectionRequest,
  ISearchRequest,
  IHotRequest,
  IHotItemsRequest,
} from "./request";

// Literal unions used by the request shapes above.
export type {
  ThingType,
  FamilyType,
  ForumlistType,
  ParameterOneOrZero,
  DomainType,
  DomainTypes,
  GuildSortType,
  PlaysType,
  PlaysSubtype,
  HotType,
  HotTypes,
  Range,
} from "./bgg-database-types";

export type {
  BggThingDto,
  BggNameDto,
  BggLinkDto,
  BggPollDto,
  BggPollSummaryDto,
  BggThingRankDto,
  BggThingStatsDto,
  BggThingVersionDto,
  BggVideoDto,
  BggCommentDto,
  BggThingCommentsDto,
  BggMarketplaceItemDto,
  BggFamilyDto,
  BggForumlistDto,
  BggForumDescriptorDto,
  BggForumDto,
  BggForumThreadDto,
  BggThreadDto,
  BggThreadArticleDto,
  BggUserDto,
  BggUserListEntryDto,
  BggUserRankedEntryDto,
  BggGuildDto,
  BggGuildMemberDto,
  BggGuildMembersDto,
  BggPlaysDto,
  BggPlayDto,
  BggPlayPlayerDto,
  BggCollectionDto,
  BggCollectionItemDto,
  BggCollectionStatusDto,
  BggCollectionStatsDto,
  BggSearchDto,
  BggSearchItemDto,
  BggHotDto,
} from "./dto/concrete";
