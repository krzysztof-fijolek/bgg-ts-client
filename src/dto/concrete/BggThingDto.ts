export interface BggNameDto {
  type: 'primary' | 'alternate' | undefined;
  sortindex: number | undefined;
  value: string | undefined;
}

export interface BggLinkDto {
  type: string | undefined;
  id: number | undefined;
  value: string | undefined;
  inbound: boolean | undefined;
}

export type BggPollDto =
  | {
      name: 'suggested_numplayers';
      title: string | undefined;
      totalvotes: number | undefined;
      results: Array<{
        numplayers: string | undefined;
        results: Array<{ value: string | undefined; numvotes: number | undefined }>;
      }>;
    }
  | {
      name: 'suggested_playerage';
      title: string | undefined;
      totalvotes: number | undefined;
      results: Array<{ value: string | undefined; numvotes: number | undefined }>;
    }
  | {
      name: 'language_dependence';
      title: string | undefined;
      totalvotes: number | undefined;
      results: Array<{ level: number | undefined; value: string | undefined; numvotes: number | undefined }>;
    };

export interface BggPollSummaryDto {
  name: string | undefined;
  title: string | undefined;
  results: Array<{ name: string | undefined; value: string | undefined }>;
}

export interface BggThingVersionDto {
  type: string | undefined;
  id: number | undefined;
  thumbnail: string | undefined;
  image: string | undefined;
  name: string | undefined;
  canonicalname: string | undefined;
  yearpublished: number | undefined;
  productcode: string | undefined;
  width: number | undefined;
  length: number | undefined;
  depth: number | undefined;
  weight: number | undefined;
  links: BggLinkDto[];
  extras: Record<string, unknown>;
}

export interface BggThingRankDto {
  type: string | undefined;
  id: number | undefined;
  name: string | undefined;
  friendlyname: string | undefined;
  value: number | undefined;
  bayesaverage: number | undefined;
}

export interface BggThingStatsDto {
  page: number | undefined;
  usersrated: number | undefined;
  average: number | undefined;
  bayesaverage: number | undefined;
  stddev: number | undefined;
  median: number | undefined;
  owned: number | undefined;
  trading: number | undefined;
  wanting: number | undefined;
  wishing: number | undefined;
  numcomments: number | undefined;
  numweights: number | undefined;
  averageweight: number | undefined;
  ranks: BggThingRankDto[];
}

export interface BggVideoDto {
  id: number;
  title: string | undefined;
  category: string | undefined;
  language: string | undefined;
  link: string | undefined;
  username: string | undefined;
  userid: number | undefined;
  postdate: Date | undefined;
}

export interface BggCommentDto {
  username: string | undefined;
  rating: number | undefined;
  value: string | undefined;
}

export interface BggThingCommentsDto {
  totalitems: number;
  page: number;
  items: BggCommentDto[];
}

export interface BggMarketplaceItemDto {
  listdate: Date | undefined;
  price: { currency: string | undefined; value: number | undefined };
  condition: string | undefined;
  notes: string | undefined;
  link: { href: string | undefined; title: string | undefined };
}

export interface BggThingDto {
  id: number;
  type: string | undefined;
  thumbnail: string | undefined;
  image: string | undefined;
  names: BggNameDto[];
  alternateNames: string[];
  description: string | undefined;
  yearpublished: number | undefined;
  minplayers: number | undefined;
  maxplayers: number | undefined;
  playingtime: number | undefined;
  minplaytime: number | undefined;
  maxplaytime: number | undefined;
  minage: number | undefined;
  links: BggLinkDto[];
  polls: BggPollDto[];
  pollSummary: BggPollSummaryDto[] | undefined;
  statistics: BggThingStatsDto | undefined;
  videos: BggVideoDto[] | undefined;
  comments: BggThingCommentsDto | undefined;
  marketplace: BggMarketplaceItemDto[] | undefined;
  versions: BggThingVersionDto[] | undefined;
  extras: Record<string, unknown>;
}
