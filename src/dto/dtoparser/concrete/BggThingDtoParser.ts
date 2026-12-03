import { BaseEntityDtoParser } from './BaseDtoParser';
import {
  BggPollDto,
  BggThingDto,
  BggThingStatsDto,
  BggThingVersionDto,
  BggVideoDto,
  BggThingCommentsDto,
  BggMarketplaceItemDto,
} from '../../concrete/BggThingDto';

const KNOWN_CHILDREN = [
  'thumbnail', 'image', 'name', 'description', 'yearpublished', 'minplayers', 'maxplayers',
  'playingtime', 'minplaytime', 'maxplaytime', 'minage', 'link', 'poll', 'poll-summary',
  'statistics', 'videos', 'comments', 'marketplacelistings', 'versions',
];

export class BggThingDtoParser extends BaseEntityDtoParser<BggThingDto> {
  protected extractData(parsed: any): any {
    return parsed?.items?.item;
  }

  protected mapItem(raw: any): BggThingDto {
    const names = this.toArray(raw?.name).map((n: any) => this.mapName(n));
    const polls: BggPollDto[] = [];
    const unknownPolls: unknown[] = [];
    for (const rawPoll of this.toArray(raw?.poll)) {
      const mapped = this.mapPoll(rawPoll);
      if (mapped) polls.push(mapped);
      else unknownPolls.push(rawPoll);
    }
    const extras = this.extras(raw, ['id', 'type'], KNOWN_CHILDREN);
    if (unknownPolls.length > 0) extras['poll'] = unknownPolls;
    return {
      id: this.int(this.attr(raw, 'id'))!,
      type: this.attr(raw, 'type'),
      thumbnail: this.text(raw?.thumbnail),
      image: this.text(raw?.image),
      names,
      alternateNames: names
        .filter((n) => n.type === 'alternate')
        .map((n) => n.value)
        .filter((v): v is string => typeof v === 'string'),
      description: this.text(raw?.description),
      yearpublished: this.int(this.attr(raw?.yearpublished, 'value')),
      minplayers: this.int(this.attr(raw?.minplayers, 'value')),
      maxplayers: this.int(this.attr(raw?.maxplayers, 'value')),
      playingtime: this.int(this.attr(raw?.playingtime, 'value')),
      minplaytime: this.int(this.attr(raw?.minplaytime, 'value')),
      maxplaytime: this.int(this.attr(raw?.maxplaytime, 'value')),
      minage: this.int(this.attr(raw?.minage, 'value')),
      links: this.toArray(raw?.link).map((l: any) => this.mapLink(l)),
      polls,
      pollSummary: raw?.['poll-summary']
        ? this.toArray(raw['poll-summary']).map((p: any) => this.mapPollSummary(p))
        : undefined,
      statistics: raw?.statistics ? this.mapStats(raw.statistics) : undefined,
      videos: raw?.videos ? this.mapVideos(raw.videos) : undefined,
      comments: raw?.comments ? this.mapComments(raw.comments) : undefined,
      marketplace: raw?.marketplacelistings ? this.mapMarket(raw.marketplacelistings) : undefined,
      versions: raw?.versions ? this.mapVersions(raw.versions) : undefined,
      extras,
    };
  }

  protected mapVersions(raw: any): BggThingVersionDto[] {
    return this.toArray(raw?.item).map((v: any) => this.mapThingVersion(v));
  }

  private mapStats(raw: any): BggThingStatsDto {
    const r = raw?.ratings ?? {};
    return {
      page: this.int(this.attr(raw, 'page')),
      usersrated: this.int(this.attr(r?.usersrated, 'value')),
      average: this.num(this.attr(r?.average, 'value')),
      bayesaverage: this.num(this.attr(r?.bayesaverage, 'value')),
      stddev: this.num(this.attr(r?.stddev, 'value')),
      median: this.num(this.attr(r?.median, 'value')),
      owned: this.int(this.attr(r?.owned, 'value')),
      trading: this.int(this.attr(r?.trading, 'value')),
      wanting: this.int(this.attr(r?.wanting, 'value')),
      wishing: this.int(this.attr(r?.wishing, 'value')),
      numcomments: this.int(this.attr(r?.numcomments, 'value')),
      numweights: this.int(this.attr(r?.numweights, 'value')),
      averageweight: this.num(this.attr(r?.averageweight, 'value')),
      ranks: this.toArray(r?.ranks?.rank).map((rk: any) => ({
        type: this.attr(rk, 'type'),
        id: this.int(this.attr(rk, 'id')),
        name: this.attr(rk, 'name'),
        friendlyname: this.attr(rk, 'friendlyname'),
        value: this.int(this.attr(rk, 'value')),
        bayesaverage: this.num(this.attr(rk, 'bayesaverage')),
      })),
    };
  }

  private mapVideos(raw: any): BggVideoDto[] {
    return this.toArray(raw?.video).map((v: any) => ({
      id: this.int(this.attr(v, 'id'))!,
      title: this.attr(v, 'title'),
      category: this.attr(v, 'category'),
      language: this.attr(v, 'language'),
      link: this.attr(v, 'link'),
      username: this.attr(v, 'username'),
      userid: this.int(this.attr(v, 'userid')),
      postdate: this.dateRfc2822(this.attr(v, 'postdate')),
    }));
  }

  private mapComments(raw: any): BggThingCommentsDto {
    return {
      totalitems: this.int(this.attr(raw, 'totalitems'), 0)!,
      page: this.int(this.attr(raw, 'page'), 1)!,
      items: this.toArray(raw?.comment).map((c: any) => ({
        username: this.attr(c, 'username'),
        rating: this.num(this.attr(c, 'rating')),
        value: this.attr(c, 'value'),
      })),
    };
  }

  private mapMarket(raw: any): BggMarketplaceItemDto[] {
    return this.toArray(raw?.listing).map((l: any) => {
      // `link` is in the response parser's ARRAY_ELEMENTS, so it arrives as an array.
      const link = this.toArray(l?.link)[0];
      return {
        // BGG sends RFC 2822 here (`Sat, 25 Feb 2017 07:28:00 +0000`).
        listdate: this.dateRfc2822(this.attr(l?.listdate, 'value')),
        price: {
          currency: this.attr(l?.price, 'currency'),
          value: this.num(this.attr(l?.price, 'value')),
        },
        condition: this.attr(l?.condition, 'value'),
        notes: this.attr(l?.notes, 'value'),
        link: {
          href: this.attr(link, 'href'),
          title: this.attr(link, 'title'),
        },
      };
    });
  }
}
