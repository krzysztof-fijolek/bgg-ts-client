import { IBggClient, IProgressCapability } from ".";
import {
  BggFamilyDto, BggThingDto, BggForumlistDto, BggForumDto, BggThreadDto, BggUserDto,
  BggGuildDto, BggHotDto,
  BggCollectionDto, BggPlaysDto, BggSearchDto,
} from "../../dto";
import {
  IThingRequest, IFamilyRequest, IForumlistRequest, IForumRequest, IThreadRequest,
  IUserRequest, IGuildRequest, IPlaysRequest, ICollectionRequest, ISearchRequest, IHotRequest,
} from '../../request';

export type IBggThingClient = IBggClient<IThingRequest, BggThingDto | BggThingDto[] | undefined, BggThingDto[]> & IProgressCapability<IThingRequest, BggThingDto[]>;
export type IBggFamilyClient = IBggClient<IFamilyRequest, BggFamilyDto | BggFamilyDto[] | undefined, BggFamilyDto[]> & IProgressCapability<IFamilyRequest, BggFamilyDto[]>;
export type IBggForumlistClient = IBggClient<IForumlistRequest, BggForumlistDto | undefined, BggForumlistDto[]>;
export type IBggForumClient = IBggClient<IForumRequest, BggForumDto | undefined, BggForumDto[]>;
export type IBggThreadClient = IBggClient<IThreadRequest, BggThreadDto | undefined, BggThreadDto[]>;
export type IBggUserClient = IBggClient<IUserRequest, BggUserDto | undefined, BggUserDto[]>;
export type IBggGuildClient = IBggClient<IGuildRequest, BggGuildDto | undefined, BggGuildDto[]>;
export type IBggPlaysClient = IBggClient<IPlaysRequest, BggPlaysDto>;
export type IBggCollectionClient = IBggClient<ICollectionRequest, BggCollectionDto>;
export type IBggSearchClient = IBggClient<ISearchRequest, BggSearchDto>;
export type IBggHotClient = IBggClient<IHotRequest, BggHotDto[]>;
