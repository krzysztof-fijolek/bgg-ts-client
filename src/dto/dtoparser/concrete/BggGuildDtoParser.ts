import { BaseEntityDtoParser } from './BaseDtoParser';
import { BggGuildDto } from '../../concrete/BggGuildDto';

export class BggGuildDtoParser extends BaseEntityDtoParser<BggGuildDto> {
  protected extractData(parsed: any): any {
    return parsed?.guild;
  }

  protected mapItem(raw: any): BggGuildDto {
    const loc = raw?.location ?? {};
    const mem = raw?.members;
    return {
      id: this.int(this.attr(raw, 'id'))!,
      name: this.attr(raw, 'name'),
      created: this.dateRfc2822(this.attr(raw, 'created')),
      category: this.text(raw?.category),
      website: this.text(raw?.website),
      manager: this.text(raw?.manager),
      description: this.text(raw?.description),
      location: {
        addr1: this.text(loc.addr1),
        addr2: this.text(loc.addr2),
        city: this.text(loc.city),
        stateorprovince: this.text(loc.stateorprovince),
        postalcode: this.text(loc.postalcode),
        country: this.text(loc.country),
      },
      members: mem ? {
        count: this.int(this.attr(mem, 'count'), 0)!,
        page: this.int(this.attr(mem, 'page'), 1)!,
        // A member without a name is dropped rather than emitted as "" (contract §1.8.3).
        users: this.toArray(mem.member)
          .map((u: any) => ({ name: this.attr(u, 'name') || undefined, date: this.dateRfc2822(this.attr(u, 'date')) }))
          .filter((u): u is { name: string; date: Date | undefined } => u.name !== undefined),
      } : undefined,
      extras: this.extras(
        raw,
        ['id', 'name', 'created', 'termsofuse'],
        ['category', 'website', 'manager', 'description', 'location', 'members'],
      ),
    };
  }
}
