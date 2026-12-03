export interface BggUserListEntryDto {
  id: number;
  name: string;
}

export interface BggUserRankedEntryDto {
  id: number;
  rank: number;
  type: string;
  name: string;
}

export interface BggUserDto {
  id: number;
  name: string | undefined;
  termsofuse: string | undefined;
  firstname: string | undefined;
  lastname: string | undefined;
  avatarlink: string | undefined;
  yearregistered: number | undefined;
  lastlogin: Date | undefined;
  stateorprovince: string | undefined;
  country: string | undefined;
  webaddress: string | undefined;
  xboxaccount: string | undefined;
  wiiaccount: string | undefined;
  psnaccount: string | undefined;
  battlenetaccount: string | undefined;
  steamaccount: string | undefined;
  traderating: number | undefined;
  marketrating: number | undefined;
  buddies: BggUserListEntryDto[] | undefined;
  guilds: BggUserListEntryDto[] | undefined;
  top: BggUserRankedEntryDto[] | undefined;
  hot: BggUserRankedEntryDto[] | undefined;
  extras: Record<string, unknown>;
}
