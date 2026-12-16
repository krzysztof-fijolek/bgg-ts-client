export interface BggGuildMemberDto {
  name: string;
  date: Date | undefined;
}

export interface BggGuildMembersDto {
  count: number;
  page: number;
  users: BggGuildMemberDto[];
}

export interface BggGuildDto {
  id: number;
  name: string | undefined;
  created: Date | undefined;
  category: string | undefined;
  website: string | undefined;
  manager: string | undefined;
  description: string | undefined;
  location: {
    addr1: string | undefined;
    addr2: string | undefined;
    city: string | undefined;
    stateorprovince: string | undefined;
    postalcode: string | undefined;
    country: string | undefined;
  };
  members: BggGuildMembersDto | undefined;
  extras: Record<string, unknown>;
}
