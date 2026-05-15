import { BaseListItemDtoParser } from './BaseDtoParser';
import { BggForumlistDto, BggForumDescriptorDto } from '../../concrete/BggForumlistDto';

export class BggForumlistDtoParser extends BaseListItemDtoParser<BggForumlistDto> {
  protected extractData(parsed: any): any {
    return parsed?.forums;
  }

  protected mapItem(raw: any): BggForumlistDto {
    return {
      type: this.attr(raw, 'type'),
      id: this.int(this.attr(raw, 'id'))!,
      forums: this.toArray(raw?.forum).map((f: any) => this.mapForum(f)),
      extras: this.extras(raw, ['type', 'id', 'termsofuse'], ['forum']),
    };
  }

  private mapForum(raw: any): BggForumDescriptorDto {
    return {
      id: this.int(this.attr(raw, 'id'))!,
      groupid: this.int(this.attr(raw, 'groupid')),
      title: this.attr(raw, 'title'),
      noposting: this.bool(this.attr(raw, 'noposting')),
      description: this.attr(raw, 'description'),
      numthreads: this.int(this.attr(raw, 'numthreads')),
      numposts: this.int(this.attr(raw, 'numposts')),
      lastpostdate: this.dateRfc2822(this.attr(raw, 'lastpostdate')),
      extras: this.extras(
        raw,
        ['id', 'groupid', 'title', 'noposting', 'description', 'numthreads', 'numposts', 'lastpostdate'],
        [],
      ),
    };
  }
}
