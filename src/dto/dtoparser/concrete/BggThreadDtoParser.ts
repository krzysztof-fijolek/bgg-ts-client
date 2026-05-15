import { BaseListItemDtoParser } from './BaseDtoParser';
import { BggThreadDto, BggThreadArticleDto } from '../../concrete/BggThreadDto';

export class BggThreadDtoParser extends BaseListItemDtoParser<BggThreadDto> {
  protected extractData(parsed: any): any {
    return parsed?.thread;
  }

  protected mapItem(raw: any): BggThreadDto {
    return {
      id: this.int(this.attr(raw, 'id'))!,
      subject: this.text(raw?.subject),
      numarticles: this.int(this.attr(raw, 'numarticles')),
      link: this.attr(raw, 'link'),
      articles: this.toArray(raw?.articles?.article).map((a: any) => this.mapArticle(a)),
      extras: this.extras(
        raw,
        ['id', 'numarticles', 'link', 'termsofuse'],
        ['subject', 'articles'],
      ),
    };
  }

  private mapArticle(raw: any): BggThreadArticleDto {
    return {
      id: this.int(this.attr(raw, 'id'))!,
      username: this.attr(raw, 'username'),
      link: this.attr(raw, 'link'),
      postdate: this.dateRfc2822(this.attr(raw, 'postdate')),
      editdate: this.dateRfc2822(this.attr(raw, 'editdate')),
      numedits: this.int(this.attr(raw, 'numedits')),
      subject: this.text(raw?.subject),
      body: this.text(raw?.body),
      extras: this.extras(
        raw,
        ['id', 'username', 'link', 'postdate', 'editdate', 'numedits'],
        ['subject', 'body'],
      ),
    };
  }
}
