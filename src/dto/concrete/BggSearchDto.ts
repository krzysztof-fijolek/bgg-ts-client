import type { BggNameDto } from './BggThingDto';

export interface BggSearchDto {
  total: number | undefined;
  termsofuse: string | undefined;
  items: BggSearchItemDto[];
  extras: Record<string, unknown>;
}

export interface BggSearchItemDto {
  id: number;
  type: string | undefined;
  name: BggNameDto;
  yearpublished: number | undefined;
  extras: Record<string, unknown>;
}
