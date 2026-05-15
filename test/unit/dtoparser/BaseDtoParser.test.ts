import { BaseListItemDtoParser } from '../../../src/dto/dtoparser/concrete/BaseDtoParser';

class TestParser extends BaseListItemDtoParser<{ id: number; name: string; extras: Record<string, unknown> }> {
  protected extractData(parsed: any): any { return parsed?.items?.item; }
  protected mapItem(raw: any) {
    return {
      id: this.int(this.attr(raw, 'id'))!,
      name: this.attr(raw, 'name') || '',
      extras: this.extras(raw, ['id', 'name'], []),
    };
  }
}

describe('BaseListItemDtoParser', () => {
  let p: TestParser;
  beforeEach(() => { p = new TestParser(); });

  it('returns [] when extractData is undefined', () => {
    expect(p.parse({ items: {} })).toEqual([]);
  });

  it('handles single item by wrapping in array', () => {
    const out = p.parse({ items: { item: { '@_id': '1', '@_name': 'A' } } });
    expect(out).toEqual([{ id: 1, name: 'A', extras: {} }]);
  });

  it('handles multiple items + collects extras', () => {
    const out = p.parse({ items: { item: [
      { '@_id': '1', '@_name': 'A' },
      { '@_id': '2', '@_name': 'B', '@_unknown': 'x' },
    ] } });
    expect(out).toHaveLength(2);
    expect(out[1].extras).toEqual({ '@_unknown': 'x' });
  });
});
