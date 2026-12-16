import type { BggLinkDto, BggNameDto } from './BggThingDto';

export interface BggFamilyDto {
  id: number;
  type: string | undefined;
  thumbnail: string | undefined;
  image: string | undefined;
  name: BggNameDto;
  description: string | undefined;
  links: BggLinkDto[];
  extras: Record<string, unknown>;
}
