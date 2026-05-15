import * as fs from 'fs';
import * as path from 'path';
import { BggHotDtoParser } from '../../../src/dto/dtoparser/concrete/BggHotDtoParser';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';

describe('BggHotDtoParser', () => {
  let parser: BggHotDtoParser;
  let xmlParser: XmlResponseParser;
  let xml: string;

  beforeAll(() => {
    xml = fs.readFileSync(
      path.join(__dirname, '../__fixtures__/response_hotitems_boardgame.xml'),
      'utf-8',
    );
  });

  beforeEach(() => {
    parser = new BggHotDtoParser();
    xmlParser = new XmlResponseParser();
  });

  it('returns items in rank order with numeric id and rank', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(out.length).toBeGreaterThan(0);
    expect(typeof out[0].id).toBe('number');
    expect(typeof out[0].rank).toBe('number');
    expect(out[0].rank).toBe(1);
  });

  it('exposes name, thumbnail, yearpublished as expected types', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const first = out[0];
    expect(typeof first.name).toBe('string');
    if (first.thumbnail !== undefined) expect(typeof first.thumbnail).toBe('string');
    if (first.yearpublished !== undefined) expect(typeof first.yearpublished).toBe('number');
  });

  it('exposes extras as an object on every item', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    out.forEach((i) => expect(typeof i.extras).toBe('object'));
  });
});
