export interface BggForumDto {
  id: number;
  title: string | undefined;
  noposting: boolean | undefined;
  numthreads: number | undefined;
  numposts: number | undefined;
  lastpostdate: Date | undefined;
  threads: BggForumThreadDto[];
  extras: Record<string, unknown>;
}

export interface BggForumThreadDto {
  id: number;
  subject: string | undefined;
  author: string | undefined;
  numarticles: number | undefined;
  postdate: Date | undefined;
  lastpostdate: Date | undefined;
  extras: Record<string, unknown>;
}
