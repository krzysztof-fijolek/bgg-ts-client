export interface BggForumlistDto {
  type: string | undefined;
  id: number;
  forums: BggForumDescriptorDto[];
  extras: Record<string, unknown>;
}

export interface BggForumDescriptorDto {
  id: number;
  groupid: number | undefined;
  title: string | undefined;
  noposting: boolean | undefined;
  description: string | undefined;
  numthreads: number | undefined;
  numposts: number | undefined;
  lastpostdate: Date | undefined;
  extras: Record<string, unknown>;
}