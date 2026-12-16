import { BaseEntityDtoParser } from './BaseDtoParser';
import { BggUserDto } from '../../concrete/BggUserDto';

export class BggUserDtoParser extends BaseEntityDtoParser<BggUserDto> {
  protected extractData(parsed: any): any {
    return parsed?.user;
  }

  protected mapItem(raw: any): BggUserDto {
    return {
      id: this.int(this.attr(raw, 'id'))!,
      name: this.attr(raw, 'name'),
      termsofuse: this.attr(raw, 'termsofuse'),
      firstname: this.attr(raw?.firstname, 'value'),
      lastname: this.attr(raw?.lastname, 'value'),
      avatarlink: this.attr(raw?.avatarlink, 'value'),
      yearregistered: this.int(this.attr(raw?.yearregistered, 'value')),
      lastlogin: this.dateIso(this.attr(raw?.lastlogin, 'value')),
      stateorprovince: this.attr(raw?.stateorprovince, 'value'),
      country: this.attr(raw?.country, 'value'),
      webaddress: this.attr(raw?.webaddress, 'value'),
      xboxaccount: this.attr(raw?.xboxaccount, 'value'),
      wiiaccount: this.attr(raw?.wiiaccount, 'value'),
      psnaccount: this.attr(raw?.psnaccount, 'value'),
      battlenetaccount: this.attr(raw?.battlenetaccount, 'value'),
      steamaccount: this.attr(raw?.steamaccount, 'value'),
      traderating: this.int(this.attr(raw?.traderating, 'value')),
      marketrating: this.int(this.attr(raw?.marketrating, 'value')),
      buddies: this.mapBuddiesOrGuilds(raw?.buddies, 'buddy'),
      guilds: this.mapBuddiesOrGuilds(raw?.guilds, 'guild'),
      top: this.mapTopHot(raw?.top),
      hot: this.mapTopHot(raw?.hot),
      extras: this.extras(
        raw,
        ['id', 'name', 'termsofuse'],
        [
          'firstname','lastname','avatarlink','yearregistered','lastlogin',
          'stateorprovince','country','webaddress','xboxaccount','wiiaccount',
          'psnaccount','battlenetaccount','steamaccount','traderating','marketrating',
          'buddies','guilds','top','hot',
        ],
      ),
    };
  }

  private mapBuddiesOrGuilds(node: any, childKey: 'buddy' | 'guild') {
    if (!node) return undefined;
    // An entry without its id or name cannot be represented (contract §1.8.3: no ""), so it is dropped.
    return this.toArray(node?.[childKey])
      .map((b: any) => ({ id: this.int(this.attr(b, 'id')), name: this.attr(b, 'name') || undefined }))
      .filter((b): b is { id: number; name: string } => b.id !== undefined && b.name !== undefined);
  }

  private mapTopHot(node: any) {
    if (!node) return undefined;
    // Entries missing a required field are dropped rather than filled with "" (contract §1.8.3).
    return this.toArray(node?.item)
      .map((it: any) => ({
        id: this.int(this.attr(it, 'id')),
        rank: this.int(this.attr(it, 'rank')),
        type: this.attr(it, 'type') || undefined,
        name: this.attr(it, 'name') || undefined,
      }))
      .filter((it): it is { id: number; rank: number; type: string; name: string } =>
        it.id !== undefined && it.rank !== undefined && it.type !== undefined && it.name !== undefined);
  }
}
