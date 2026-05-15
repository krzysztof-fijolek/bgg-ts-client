import type { BggLinkDto } from './BggThingDto';

export interface BggFamilyDto {
  id: number;
  type: string | undefined;
  thumbnail: string | undefined;
  image: string | undefined;
  name: { type: 'primary' | 'alternate' | undefined; sortindex: number | undefined; value: string | undefined };
  description: string | undefined;
  links: BggLinkDto[];
  extras: Record<string, unknown>;
}
