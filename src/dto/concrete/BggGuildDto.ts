export interface BggGuildDto {
  id: number;
  name: string | undefined;
  created: Date | undefined;
  category: string | undefined;
  website: string | undefined;
  manager: string | undefined;
  description: string | undefined;
  location: {
    addr1?: string;
    addr2?: string;
    city?: string;
    stateorprovince?: string;
    postalcode?: string;
    country?: string;
  };
  members: {
    count: number;
    page: number;
    users: { name: string; date: Date | undefined }[];
  };
  extras: Record<string, unknown>;
}
