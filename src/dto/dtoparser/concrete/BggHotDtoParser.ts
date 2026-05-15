import { BggHotDto } from '../../concrete';
import { BaseListItemDtoParser } from './BaseDtoParser';

export class BggHotDtoParser extends BaseListItemDtoParser<BggHotDto> {
  protected extractData(parsed: any): any {
    return parsed?.items?.item;
  }

  protected mapItem(raw: any): BggHotDto {
    return {
      id: this.int(this.attr(raw, 'id'))!,
      rank: this.int(this.attr(raw, 'rank'))!,
      thumbnail: this.attr(raw?.thumbnail, 'value'),
      name: this.attr(this.toArray(raw?.name)[0], 'value'),
      yearpublished: this.int(this.attr(raw?.yearpublished, 'value')),
      extras: this.extras(raw, ['id', 'rank'], ['thumbnail', 'name', 'yearpublished']),
    };
  }
}
