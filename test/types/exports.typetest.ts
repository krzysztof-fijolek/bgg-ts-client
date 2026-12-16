// Every public type name must be importable from the root; internal names must not be.
import type {
  BggErrorKind, BggParseErrorReason,
  BggClientOptions, RequestOptions, ProgressOptions, QueryOptions, IterateOptions, ParseOptions, ProgressResponseDto,
  FetchLike, FetchResponseLike, RetryOptions, RetryPolicy, ThrottleOptions, Limiter, CacheAdapter, CacheOptions,
  EndpointClient, BatchEndpointClient, PagedEndpointClient,
  IThingRequest, IFamilyRequest, IForumlistRequest, IForumRequest, IThreadRequest, IUserRequest, IGuildRequest,
  IPlaysRequest, ICollectionRequest, ISearchRequest, IHotRequest, IHotItemsRequest,
  ThingType, FamilyType, ForumlistType, ParameterOneOrZero, DomainType, DomainTypes, GuildSortType, PlaysType,
  PlaysSubtype, HotType, HotTypes,
  BggThingDto, BggNameDto, BggLinkDto, BggPollDto, BggPollSummaryDto, BggThingRankDto, BggThingStatsDto,
  BggThingVersionDto, BggVideoDto, BggCommentDto, BggThingCommentsDto, BggMarketplaceItemDto, BggFamilyDto,
  BggForumlistDto, BggForumDescriptorDto, BggForumDto, BggForumThreadDto, BggThreadDto, BggThreadArticleDto,
  BggUserDto, BggUserListEntryDto, BggUserRankedEntryDto, BggGuildDto, BggGuildMemberDto, BggGuildMembersDto,
  BggPlaysDto, BggPlayDto, BggPlayPlayerDto, BggCollectionDto, BggCollectionItemDto, BggCollectionStatusDto,
  BggCollectionStatsDto, BggSearchDto, BggSearchItemDto, BggHotDto,
} from '../../src';

// @ts-expect-error internal since 1.0
import type { IFetcher } from '../../src';
// @ts-expect-error internal since 1.0
import type { ResolvedRetryOptions } from '../../src';
// @ts-expect-error internal since 1.0
import type { PaginationRequestDto } from '../../src';
// @ts-expect-error internal since 1.0
import type { IRequest } from '../../src';
// @ts-expect-error internal since 1.0
import type { Range } from '../../src';
// @ts-expect-error internal since 1.0
import type { IBggThingClient } from '../../src';
// @ts-expect-error removed value
import { DEFAULT_RETRY_OPTIONS } from '../../src';

// Keep the imports "used" so noUnusedLocals cannot hide a missing name.
export type AllPublicTypes = [
  BggErrorKind, BggParseErrorReason, BggClientOptions, RequestOptions, ProgressOptions, QueryOptions,
  IterateOptions, ParseOptions, ProgressResponseDto<number>, FetchLike, FetchResponseLike, RetryOptions,
  RetryPolicy, ThrottleOptions, Limiter, CacheAdapter, CacheOptions,
  EndpointClient<IUserRequest, BggUserDto>, BatchEndpointClient<IThingRequest, BggThingDto>,
  PagedEndpointClient<IPlaysRequest, BggPlaysDto, BggPlayDto>,
  IFamilyRequest, IForumlistRequest, IForumRequest, IThreadRequest, IGuildRequest, ICollectionRequest,
  ISearchRequest, IHotRequest, IHotItemsRequest,
  ThingType, FamilyType, ForumlistType, ParameterOneOrZero, DomainType, DomainTypes, GuildSortType, PlaysType,
  PlaysSubtype, HotType, HotTypes,
  BggNameDto, BggLinkDto, BggPollDto, BggPollSummaryDto, BggThingRankDto, BggThingStatsDto, BggThingVersionDto,
  BggVideoDto, BggCommentDto, BggThingCommentsDto, BggMarketplaceItemDto, BggFamilyDto, BggForumlistDto,
  BggForumDescriptorDto, BggForumDto, BggForumThreadDto, BggThreadDto, BggThreadArticleDto, BggUserListEntryDto,
  BggUserRankedEntryDto, BggGuildDto, BggGuildMemberDto, BggGuildMembersDto, BggPlayPlayerDto, BggCollectionDto,
  BggCollectionItemDto, BggCollectionStatusDto, BggCollectionStatsDto, BggSearchDto, BggSearchItemDto, BggHotDto,
];
// Value import above is only a negative probe; reference it so it is not flagged unused.
void DEFAULT_RETRY_OPTIONS;
