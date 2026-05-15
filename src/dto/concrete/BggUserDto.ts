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
  buddies: { id: number; name: string }[] | undefined;
  guilds: { id: number; name: string }[] | undefined;
  top: { id: number; rank: number; type: string; name: string }[] | undefined;
  hot: { id: number; rank: number; type: string; name: string }[] | undefined;
  extras: Record<string, unknown>;
}
