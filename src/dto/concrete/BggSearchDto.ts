export interface BggSearchDto {
  total: number | undefined;
  termsofuse: string | undefined;
  items: BggSearchItemDto[];
}

export interface BggSearchItemDto {
  id: number;
  type: string | undefined;
  name: { type: 'primary' | 'alternate' | undefined; sortindex: number | undefined; value: string | undefined };
  yearpublished: number | undefined;
  extras: Record<string, unknown>;
}
