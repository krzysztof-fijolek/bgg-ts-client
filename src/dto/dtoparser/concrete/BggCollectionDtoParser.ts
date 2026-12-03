import { BaseDtoParser } from './BaseDtoParser';
import {
  BggCollectionDto,
  BggCollectionItemDto,
  BggCollectionStatusDto,
  BggCollectionStatsDto,
} from '../../concrete/BggCollectionDto';
import { BggThingRankDto, BggThingVersionDto } from '../../concrete/BggThingDto';

export class BggCollectionDtoParser extends BaseDtoParser<BggCollectionDto> {
  parse(parsedXml: any): BggCollectionDto {
    const wrapper = parsedXml?.items ?? {};
    const items = this.toArray(wrapper?.item).map((raw: any) => this.mapItem(raw));
    return {
      totalitems: this.int(this.attr(wrapper, 'totalitems')),
      pubdate: this.dateRfc2822(this.attr(wrapper, 'pubdate')),
      termsofuse: this.attr(wrapper, 'termsofuse'),
      items,
      extras: this.extras(wrapper, ['totalitems', 'pubdate', 'termsofuse'], ['item']),
    };
  }

  private mapItem(raw: any): BggCollectionItemDto {
    const nameNode = this.toArray(raw?.name)[0];
    return {
      objecttype: this.attr(raw, 'objecttype'),
      objectid: this.int(this.attr(raw, 'objectid'))!,
      subtype: this.attr(raw, 'subtype'),
      collid: this.int(this.attr(raw, 'collid'))!,
      name: this.text(nameNode),
      nameSortindex: this.int(this.attr(nameNode, 'sortindex')),
      originalname: this.text(raw?.originalname),
      yearpublished: this.int(this.text(raw?.yearpublished)),
      image: this.text(raw?.image),
      thumbnail: this.text(raw?.thumbnail),
      status: this.mapStatus(raw?.status),
      numplays: this.int(this.text(raw?.numplays)),
      // `comment` is in ARRAY_ELEMENTS (for thing comments), so it arrives as an array.
      comment: this.text(this.toArray(raw?.comment)[0]),
      wishlistcomment: this.text(raw?.wishlistcomment),
      wantpartslist: this.text(raw?.wantpartslist),
      haspartslist: this.text(raw?.haspartslist),
      conditiontext: this.text(raw?.conditiontext),
      stats: raw?.stats ? this.mapStats(raw.stats) : undefined,
      version: raw?.version ? this.mapVersion(raw.version) : undefined,
      extras: this.extras(
        raw,
        ['objecttype', 'objectid', 'subtype', 'collid'],
        [
          'name', 'originalname', 'yearpublished', 'image', 'thumbnail', 'status',
          'numplays', 'comment', 'wishlistcomment', 'wantpartslist', 'haspartslist',
          'conditiontext', 'stats', 'version',
        ],
      ),
    };
  }

  private mapStatus(raw: any): BggCollectionStatusDto {
    return {
      own: this.bool(this.attr(raw, 'own')),
      prevowned: this.bool(this.attr(raw, 'prevowned')),
      fortrade: this.bool(this.attr(raw, 'fortrade')),
      want: this.bool(this.attr(raw, 'want')),
      wanttoplay: this.bool(this.attr(raw, 'wanttoplay')),
      wanttobuy: this.bool(this.attr(raw, 'wanttobuy')),
      wishlist: this.bool(this.attr(raw, 'wishlist')),
      wishlistpriority: this.int(this.attr(raw, 'wishlistpriority')),
      preordered: this.bool(this.attr(raw, 'preordered')),
      lastmodified: this.dateBggLocal(this.attr(raw, 'lastmodified')),
    };
  }

  private mapStats(raw: any): BggCollectionStatsDto {
    const r = raw?.rating ?? {};
    const ranks: BggThingRankDto[] = this.toArray(r?.ranks?.rank).map((rk: any) => ({
      type: this.attr(rk, 'type'),
      id: this.int(this.attr(rk, 'id')),
      name: this.attr(rk, 'name'),
      friendlyname: this.attr(rk, 'friendlyname'),
      value: this.int(this.attr(rk, 'value')),
      bayesaverage: this.num(this.attr(rk, 'bayesaverage')),
    }));
    return {
      minplayers: this.int(this.attr(raw, 'minplayers')),
      maxplayers: this.int(this.attr(raw, 'maxplayers')),
      minplaytime: this.int(this.attr(raw, 'minplaytime')),
      maxplaytime: this.int(this.attr(raw, 'maxplaytime')),
      playingtime: this.int(this.attr(raw, 'playingtime')),
      numowned: this.int(this.attr(raw, 'numowned')),
      rating: {
        value: this.num(this.attr(r, 'value')),
        usersrated: this.int(this.attr(r?.usersrated, 'value')),
        average: this.num(this.attr(r?.average, 'value')),
        bayesaverage: this.num(this.attr(r?.bayesaverage, 'value')),
        stddev: this.num(this.attr(r?.stddev, 'value')),
        median: this.num(this.attr(r?.median, 'value')),
        ranks,
      },
    };
  }

  private mapVersion(raw: any): BggThingVersionDto[] {
    return this.toArray(raw?.item).map((v: any) => this.mapThingVersion(v));
  }
}
