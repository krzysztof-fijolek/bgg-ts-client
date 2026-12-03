import { BaseDtoParser } from './BaseDtoParser';
import { BggPlaysDto, BggPlayDto, BggPlayPlayerDto } from '../../concrete/BggPlayDto';

export class BggPlayDtoParser extends BaseDtoParser<BggPlaysDto> {
  parse(parsedXml: any): BggPlaysDto {
    const wrapper = parsedXml?.plays ?? {};
    const plays = this.toArray(wrapper?.play).map((raw: any) => this.mapPlay(raw));
    return {
      username: this.attr(wrapper, 'username'),
      userid: this.int(this.attr(wrapper, 'userid')),
      total: this.int(this.attr(wrapper, 'total')),
      page: this.int(this.attr(wrapper, 'page')),
      termsofuse: this.attr(wrapper, 'termsofuse'),
      plays,
      extras: this.extras(wrapper, ['username', 'userid', 'total', 'page', 'termsofuse'], ['play']),
    };
  }

  private mapPlay(raw: any): BggPlayDto {
    return {
      id: this.int(this.attr(raw, 'id'))!,
      date: this.dateIso(this.attr(raw, 'date')),
      quantity: this.int(this.attr(raw, 'quantity')),
      length: this.int(this.attr(raw, 'length')),
      incomplete: this.bool(this.attr(raw, 'incomplete')),
      nowinstats: this.bool(this.attr(raw, 'nowinstats')),
      location: this.attr(raw, 'location'),
      item: (() => {
        const itemNode = this.toArray(raw?.item)[0];
        return {
          name: this.attr(itemNode, 'name'),
          objecttype: this.attr(itemNode, 'objecttype'),
          objectid: this.int(this.attr(itemNode, 'objectid'))!,
        };
      })(),
      comments: this.text(raw?.comments),
      players: this.toArray(raw?.players?.player).map((p: any) => this.mapPlayer(p)),
      extras: this.extras(
        raw,
        ['id', 'date', 'quantity', 'length', 'incomplete', 'nowinstats', 'location'],
        ['item', 'comments', 'players'],
      ),
    };
  }

  private mapPlayer(raw: any): BggPlayPlayerDto {
    return {
      username: this.attr(raw, 'username'),
      userid: this.int(this.attr(raw, 'userid')),
      name: this.attr(raw, 'name'),
      startposition: this.attr(raw, 'startposition'),
      color: this.attr(raw, 'color'),
      score: this.attr(raw, 'score'),
      new: this.bool(this.attr(raw, 'new')),
      rating: this.num(this.attr(raw, 'rating')),
      win: this.bool(this.attr(raw, 'win')),
      extras: this.extras(
        raw,
        ['username', 'userid', 'name', 'startposition', 'color', 'score', 'new', 'rating', 'win'],
        [],
      ),
    };
  }
}
