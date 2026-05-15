import { BaseListItemDtoParser } from './BaseDtoParser';
import { BggForumDto, BggForumThreadDto } from '../../concrete/BggForumDto';

export class BggForumDtoParser extends BaseListItemDtoParser<BggForumDto> {
  protected extractData(parsed: any): any {
    return parsed?.forum;
  }

  protected mapItem(raw: any): BggForumDto {
    return {
      id: this.int(this.attr(raw, 'id'))!,
      title: this.attr(raw, 'title'),
      noposting: this.bool(this.attr(raw, 'noposting')),
      numthreads: this.int(this.attr(raw, 'numthreads')),
      numposts: this.int(this.attr(raw, 'numposts')),
      lastpostdate: this.dateRfc2822(this.attr(raw, 'lastpostdate')),
      threads: this.toArray(raw?.threads?.thread).map((t: any) => this.mapThread(t)),
      extras: this.extras(
        raw,
        ['id', 'title', 'noposting', 'numthreads', 'numposts', 'lastpostdate', 'termsofuse'],
        ['threads'],
      ),
    };
  }

  private mapThread(raw: any): BggForumThreadDto {
    return {
      id: this.int(this.attr(raw, 'id'))!,
      subject: this.attr(raw, 'subject'),
      author: this.attr(raw, 'author'),
      numarticles: this.int(this.attr(raw, 'numarticles')),
      postdate: this.dateRfc2822(this.attr(raw, 'postdate')),
      lastpostdate: this.dateRfc2822(this.attr(raw, 'lastpostdate')),
      extras: this.extras(raw, ['id', 'subject', 'author', 'numarticles', 'postdate', 'lastpostdate'], []),
    };
  }
}
