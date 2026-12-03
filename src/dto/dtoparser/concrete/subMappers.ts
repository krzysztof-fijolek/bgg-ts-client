import { toArray, attr, text, int, num, bool, extras } from './helpers';
import type { BggPollDto, BggThingVersionDto } from '../../concrete/BggThingDto';

export function mapName(raw: any) {
  return {
    type: attr<'primary' | 'alternate'>(raw, 'type'),
    sortindex: int(attr(raw, 'sortindex')),
    value: attr(raw, 'value'),
  };
}

export function mapLink(raw: any) {
  return {
    type: attr(raw, 'type'),
    id: int(attr(raw, 'id')),
    value: attr(raw, 'value'),
    inbound: bool(attr(raw, 'inbound')),
  };
}

export function mapPoll(raw: any): BggPollDto | undefined {
  const name = attr(raw, 'name') as BggPollDto['name'];
  const title = attr(raw, 'title');
  const totalvotes = int(attr(raw, 'totalvotes'));

  if (name === 'suggested_numplayers') {
    const results = toArray(raw?.results).map((rb: any) => ({
      numplayers: attr<string>(rb, 'numplayers'),
      results: toArray(rb?.result).map((r: any) => ({
        value: attr(r, 'value'),
        numvotes: int(attr(r, 'numvotes')),
      })),
    }));
    return { name, title, totalvotes, results };
  }

  if (name === 'suggested_playerage') {
    const inner = raw?.results?.result ?? raw?.results;
    const results = toArray(inner).map((r: any) => ({
      value: attr(r, 'value'),
      numvotes: int(attr(r, 'numvotes')),
    }));
    return { name, title, totalvotes, results };
  }

  if (name !== 'language_dependence') return undefined;

  const inner = raw?.results?.result ?? raw?.results;
  const results = toArray(inner).map((r: any) => ({
    level: int(attr(r, 'level')),
    value: attr(r, 'value'),
    numvotes: int(attr(r, 'numvotes')),
  }));
  return { name, title, totalvotes, results };
}

export function mapThingVersion(raw: any): BggThingVersionDto {
  return {
    type: attr(raw, 'type'),
    id: int(attr(raw, 'id')),
    thumbnail: text(raw?.thumbnail),
    image: text(raw?.image),
    name: attr(toArray(raw?.name)[0], 'value'),
    canonicalname: attr(raw?.canonicalname, 'value'),
    yearpublished: int(attr(raw?.yearpublished, 'value')),
    productcode: attr(raw?.productcode, 'value'),
    width: num(attr(raw?.width, 'value')),
    length: num(attr(raw?.length, 'value')),
    depth: num(attr(raw?.depth, 'value')),
    weight: num(attr(raw?.weight, 'value')),
    links: toArray(raw?.link).map(mapLink),
    extras: extras(
      raw,
      ['type', 'id'],
      ['thumbnail', 'image', 'name', 'canonicalname', 'yearpublished', 'productcode', 'width', 'length', 'depth', 'weight', 'link'],
    ),
  };
}

export function mapPollSummary(raw: any) {
  return {
    name: attr(raw, 'name'),
    title: attr(raw, 'title'),
    results: toArray(raw?.result).map((r: any) => ({
      name: attr(r, 'name'),
      value: attr(r, 'value'),
    })),
  };
}
