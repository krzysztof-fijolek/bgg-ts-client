export interface BggHotDto {
  id: number;
  rank: number;
  thumbnail: string | undefined;
  name: string | undefined;
  yearpublished: number | undefined;
  extras: Record<string, unknown>;
}
