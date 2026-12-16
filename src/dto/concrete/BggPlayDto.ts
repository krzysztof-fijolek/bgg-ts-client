export interface BggPlaysDto {
  username: string | undefined;
  userid: number | undefined;
  total: number | undefined;
  page: number | undefined;
  termsofuse: string | undefined;
  plays: BggPlayDto[];
  extras: Record<string, unknown>;
}

export interface BggPlayDto {
  id: number;
  date: Date | undefined;
  quantity: number | undefined;
  length: number | undefined;
  incomplete: boolean | undefined;
  nowinstats: boolean | undefined;
  location: string | undefined;
  item: { name: string | undefined; objecttype: string | undefined; objectid: number };
  comments: string | undefined;
  players: BggPlayPlayerDto[];
  extras: Record<string, unknown>;
}

export interface BggPlayPlayerDto {
  username: string | undefined;
  userid: number | undefined;
  name: string | undefined;
  startposition: string | undefined;
  color: string | undefined;
  score: string | undefined;
  new: boolean | undefined;
  rating: number | undefined;
  win: boolean | undefined;
  extras: Record<string, unknown>;
}
