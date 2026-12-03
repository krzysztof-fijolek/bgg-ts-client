import { BaseDtoParser } from './BaseDtoParser';
import { BggSearchDto, BggSearchItemDto } from '../../concrete/BggSearchDto';

export class BggSearchDtoParser extends BaseDtoParser<BggSearchDto> {
  parse(parsedXml: any): BggSearchDto {
    const wrapper = parsedXml?.items ?? {};
    const items = this.toArray(wrapper?.item).map((raw: any) => this.mapItem(raw));
    return {
      total: this.int(this.attr(wrapper, 'total')),
      termsofuse: this.attr(wrapper, 'termsofuse'),
      items,
      extras: this.extras(wrapper, ['total', 'termsofuse'], ['item']),
    };
  }

  private mapItem(raw: any): BggSearchItemDto {
    return {
      id: this.int(this.attr(raw, 'id'))!,
      type: this.attr(raw, 'type'),
      name: this.mapName(this.toArray(raw?.name)[0]) as BggSearchItemDto['name'],
      yearpublished: this.int(this.attr(raw?.yearpublished, 'value')),
      extras: this.extras(raw, ['id', 'type'], ['name', 'yearpublished']),
    };
  }
}
