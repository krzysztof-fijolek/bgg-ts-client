// Public API. Everything a consumer needs is reachable from this entry point;
// the `exports` map in package.json deliberately forbids deep imports into dist.

export { BggClient } from "./master";

export { BGG_API_BASE_URL } from "./constants";

export {
  BggClientError,
  BggApiError,
  BggParseError,
  BggTimeoutError,
  BggRateLimitError,
} from "./errors";

// Options accepted by BggClient.Create / BggClient.CreateNew.
export { BggClientOptions } from "./client/dto/BggClientOptions";
export { QueryOptions, PaginationRequestDto, ProgressResponseDto } from "./client/dto";

// Retry policy configuration.
export { DEFAULT_RETRY_OPTIONS } from "./fetcher";
export type { RetryOptions, RetryPolicy, ResolvedRetryOptions } from "./fetcher";

// Request shapes, one per endpoint.
export {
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
  IHotItemsRequest,
} from "./request";

// Literal unions used by the request shapes above.
export {
  ThingType,
  FamilyType,
  ForumlistType,
  ParameterOneOrZero,
  DomainTypes,
  GuildSortType,
  PlaysType,
  PlaysSubtype,
  HotTypes,
  Range,
} from "./bgg-database-types";

export {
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
  BggGuildDto,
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
