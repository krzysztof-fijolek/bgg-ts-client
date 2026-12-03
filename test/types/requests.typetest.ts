import type {
  IPlaysRequest, ISearchRequest, IHotRequest, IHotItemsRequest, IUserRequest, ICollectionRequest,
  HotType, HotTypes, DomainType, DomainTypes, PlaysSubtype,
} from '../../src';

// Compile-only: checked by `yarn typecheck` (tsconfig.typetest.json). Never run by jest.

// @ts-expect-error 'nope' is not a PlaysSubtype
export const badSubtype: IPlaysRequest = { username: 'x', subtype: 'nope' };
// @ts-expect-error rpgissue is excluded from PlaysSubtype
export const rpgissue: PlaysSubtype = 'rpgissue';
export const okSubtype: IPlaysRequest = { username: 'x', subtype: 'boardgame' };

// @ts-expect-error search has no id
export const searchId: ISearchRequest = { query: 'x', id: 1 };
// @ts-expect-error exact is 0 | 1
export const searchExact: ISearchRequest = { query: 'x', exact: 2 };
export const searchOk: ISearchRequest = { query: 'x', exact: 1, type: ['boardgame'] };

// @ts-expect-error hot has no id
export const hotId: IHotRequest = { id: 1 };

// @ts-expect-error user has no id
export const userId: IUserRequest = { name: 'x', id: 1 };

// @ts-expect-error username is required
export const noUsername: ICollectionRequest = { stats: 1 };
export const collectionOk: ICollectionRequest = { username: 'x', minrating: 7.5, minbggrating: -1, id: [1, 2] };
// @ts-expect-error wishlistpriority is 1..5
export const badPriority: ICollectionRequest = { username: 'x', wishlistpriority: 6 };

// Deprecated aliases remain assignable to the new names.
export const hot: IHotItemsRequest = { type: 'boardgame' };
export const hotType: HotType = 'rpgperson';
export const hotTypes: HotTypes = hotType;
export const domain: DomainType = 'rpg';
export const domains: DomainTypes = domain;
