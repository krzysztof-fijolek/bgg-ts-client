import {
  toArray, attr, text, int, num, bool,
  dateIso, dateBggLocal, dateRfc2822, extras,
} from './helpers';
import { mapName, mapLink, mapPoll, mapPollSummary, mapThingVersion } from './subMappers';
import { IDtoParser } from '../interface';

export abstract class BaseDtoParser<TResponse> implements IDtoParser<TResponse> {
  abstract parse(parsedXml: any): TResponse;

  protected toArray<U>(v: U | U[] | undefined | null): U[] { return toArray(v); }
  protected attr<U = string>(node: any, key: string, defaultValue?: U): U | undefined {
    return attr<U>(node, key, defaultValue);
  }
  protected text(node: any): string | undefined { return text(node); }
  protected int(v: unknown, d?: number): number | undefined { return int(v, d); }
  protected num(v: unknown, d?: number): number | undefined { return num(v, d); }
  protected bool(v: unknown): boolean | undefined { return bool(v); }
  protected dateIso(v: unknown): Date | undefined { return dateIso(v); }
  protected dateBggLocal(v: unknown): Date | undefined { return dateBggLocal(v); }
  protected dateRfc2822(v: unknown): Date | undefined { return dateRfc2822(v); }
  protected extras(node: any, knownAttrs: string[], knownChildren: string[]): Record<string, unknown> {
    return extras(node, knownAttrs, knownChildren);
  }

  protected mapName = mapName;
  protected mapLink = mapLink;
  protected mapPoll = mapPoll;
  protected mapPollSummary = mapPollSummary;
  protected mapThingVersion = mapThingVersion;
}

export abstract class BaseListItemDtoParser<TItem> extends BaseDtoParser<TItem[]> {
  parse(parsedXml: any): TItem[] {
    const data = this.extractData(parsedXml);
    return this.toArray(data).map((raw) => this.mapItem(raw));
  }

  protected abstract extractData(parsedXml: any): any;
  protected abstract mapItem(raw: any): TItem;
}

/**
 * A list parser for the endpoints that look an entity up by id or name. BGG
 * marks an entity it does not have with an empty or absent `id`, or with an
 * `<error>` child; such items are dropped, so a missing entity is simply not
 * in the list.
 */
export abstract class BaseEntityDtoParser<TItem> extends BaseListItemDtoParser<TItem> {
  parse(parsedXml: any): TItem[] {
    return this.toArray(this.extractData(parsedXml))
      .filter((raw) => !this.isMissing(raw))
      .map((raw) => this.mapItem(raw));
  }

  private isMissing(raw: any): boolean {
    if (raw === null || typeof raw !== 'object') return true;
    if (raw.error !== undefined) return true;
    const id = this.attr<string>(raw, 'id');
    return id === undefined || String(id).trim() === '';
  }
}
