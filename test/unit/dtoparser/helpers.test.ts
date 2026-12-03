import {
  toArray, attr, text, int, num, bool,
  dateIso, dateBggLocal, dateRfc2822, extras,
} from '../../../src/dto/dtoparser/concrete/helpers';

describe('toArray', () => {
  it('returns [] for undefined / null', () => {
    expect(toArray(undefined)).toEqual([]);
    expect(toArray(null as any)).toEqual([]);
  });
  it('wraps a single value', () => {
    expect(toArray(42)).toEqual([42]);
  });
  it('returns the array as-is', () => {
    expect(toArray([1, 2])).toEqual([1, 2]);
  });
});

describe('attr', () => {
  it('reads @_-prefixed attributes', () => {
    expect(attr({ '@_id': '174430' }, 'id')).toBe('174430');
  });
  it('returns defaultValue when missing', () => {
    expect(attr({}, 'id', '0')).toBe('0');
  });
});

describe('text', () => {
  it('reads #text', () => {
    expect(text({ '#text': 'hi' })).toBe('hi');
  });
  it('returns string node as-is', () => {
    expect(text('hello')).toBe('hello');
  });
});

describe('int / num', () => {
  it('coerces numeric strings', () => {
    expect(int('42')).toBe(42);
    expect(num('3.14')).toBeCloseTo(3.14);
  });
  it('returns undefined for empty / non-numeric', () => {
    expect(int('')).toBeUndefined();
    expect(int('abc')).toBeUndefined();
  });
  it('honors defaultValue', () => {
    expect(int(undefined, 0)).toBe(0);
  });
});

describe('bool', () => {
  it('reads "0" / "1"', () => {
    expect(bool('0')).toBe(false);
    expect(bool('1')).toBe(true);
  });
  it('returns undefined for missing', () => {
    expect(bool(undefined)).toBeUndefined();
    expect(bool('')).toBeUndefined();
  });
});

describe('dateIso', () => {
  it('parses YYYY-MM-DD', () => {
    const d = dateIso('2017-12-03');
    expect(d!.getUTCFullYear()).toBe(2017);
  });
  it('parses full ISO 8601', () => {
    const d = dateIso('2017-12-03T10:00:00Z');
    expect(d!.toISOString()).toBe('2017-12-03T10:00:00.000Z');
  });
  it('returns undefined for epoch-zero sentinel', () => {
    expect(dateIso('0000-00-00')).toBeUndefined();
    expect(dateIso('1970-01-01')).toBeUndefined();
  });
});

describe('dateBggLocal', () => {
  it('parses BGG-local "YYYY-MM-DD HH:MM:SS" treating it as UTC', () => {
    const d = dateBggLocal('2022-01-29 10:15:08');
    expect(d!.toISOString()).toBe('2022-01-29T10:15:08.000Z');
  });
});

describe('dateRfc2822', () => {
  it('parses BGG forum date', () => {
    const d = dateRfc2822('Sat, 15 Jan 2022 17:12:38 +0000');
    expect(d!.toISOString()).toBe('2022-01-15T17:12:38.000Z');
  });

  it('maps the epoch "never" sentinel to undefined', () => {
    expect(dateRfc2822('Thu, 01 Jan 1970 00:00:00 +0000')).toBeUndefined();
    expect(dateRfc2822('Thu, 01 Jan 1970 01:00:00 +0100')).toBeUndefined();
    expect(dateRfc2822('Thu, 01 Jan 1970 00:00:01 +0000')!.getTime()).toBe(1000);
  });
});

describe('extras', () => {
  it('collects unknown @_attrs and unknown children', () => {
    const node = {
      '@_id': '1', '@_unknownAttr': 'x',
      knownChild: 'a', surpriseChild: { '@_v': '7' },
    };
    const e = extras(node, ['id'], ['knownChild']);
    expect(e).toEqual({
      '@_unknownAttr': 'x',
      surpriseChild: { '@_v': '7' },
    });
  });
});

describe('empty values (contract §1.8.3)', () => {
  it('text() is undefined for an empty or blank element', () => {
    expect(text('')).toBeUndefined();
    expect(text({ '#text': '' })).toBeUndefined();
    expect(text('  \n\t')).toBeUndefined();
    expect(text(' a ')).toBe(' a ');
  });

  it('int() and num() are undefined for a blank string, not 0', () => {
    expect(int(' ')).toBeUndefined();
    expect(num('\t')).toBeUndefined();
    expect(int(' ', 5)).toBe(5);
    expect(int(' 7 ')).toBe(7);
  });

  it('dateBggLocal() maps the zero date to undefined', () => {
    expect(dateBggLocal('0000-00-00 00:00:00')).toBeUndefined();
    expect(dateBggLocal('2020-00-10 00:00:00')).toBeUndefined();
    expect(dateBggLocal('2020-02-00 00:00:00')).toBeUndefined();
  });
});
