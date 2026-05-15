import { BaseListItemDtoParser } from './BaseDtoParser';
import { BggFamilyDto } from '../../concrete/BggFamilyDto';

export class BggFamilyDtoParser extends BaseListItemDtoParser<BggFamilyDto> {
  protected extractData(parsed: any): any {
    return parsed?.items?.item;
  }

  protected mapItem(raw: any): BggFamilyDto {
    return {
      id: this.int(this.attr(raw, 'id'))!,
      type: this.attr(raw, 'type'),
      thumbnail: this.text(raw?.thumbnail),
      image: this.text(raw?.image),
      name: this.mapName(this.toArray(raw?.name)[0]) as BggFamilyDto['name'],
      description: this.text(raw?.description),
      links: this.toArray(raw?.link).map((l: any) => this.mapLink(l)),
      extras: this.extras(
        raw,
        ['id', 'type'],
        ['thumbnail', 'image', 'name', 'description', 'link'],
      ),
    };
  }
}
