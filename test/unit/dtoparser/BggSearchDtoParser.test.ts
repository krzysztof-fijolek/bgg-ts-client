import * as fs from 'fs';
import * as path from 'path';
import { BggSearchDtoParser } from '../../../src/dto/dtoparser/concrete/BggSearchDtoParser';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';

function loadFixture(filename: string): string {
  const raw = fs.readFileSync(
    path.join(__dirname, '../__fixtures__', filename),
    'utf-8',
  );
  const idx = raw.indexOf('<?xml');
  return idx >= 0 ? raw.slice(idx) : raw;
}

describe('BggSearchDtoParser', () => {
  let parser: BggSearchDtoParser;
  let xmlParser: XmlResponseParser;

  beforeEach(() => {
    parser = new BggSearchDtoParser();
    xmlParser = new XmlResponseParser();
  });

  it('parses wrapper-level metadata (total, termsofuse)', async () => {
    const xml = loadFixture('response_search_gloom.xml');
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(typeof out.total).toBe('number');
    expect(out.total).toBeGreaterThan(0);
    expect(typeof out.termsofuse).toBe('string');
    expect(Array.isArray(out.items)).toBe(true);
  });

  it('parses search results with id (number), type, name', async () => {
    const xml = loadFixture('response_search_gloom.xml');
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(out.items.length).toBeGreaterThan(0);
    expect(typeof out.items[0].id).toBe('number');
    expect(typeof out.items[0].type).toBe('string');
    expect(out.items[0].name.value).toBeDefined();
    expect(typeof out.items[0].name.value).toBe('string');
  });

  it('coerces yearpublished to number when present', async () => {
    const xml = loadFixture('response_search_gloom.xml');
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const withYear = out.items.find((i) => i.yearpublished !== undefined);
    if (withYear) expect(typeof withYear.yearpublished).toBe('number');
  });
});
