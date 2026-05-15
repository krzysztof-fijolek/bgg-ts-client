export interface BggThreadDto {
  id: number;
  subject: string | undefined;
  numarticles: number | undefined;
  link: string | undefined;
  articles: BggThreadArticleDto[];
  extras: Record<string, unknown>;
}

export interface BggThreadArticleDto {
  id: number;
  username: string | undefined;
  link: string | undefined;
  postdate: Date | undefined;
  editdate: Date | undefined;
  numedits: number | undefined;
  subject: string | undefined;
  body: string | undefined;
  extras: Record<string, unknown>;
}