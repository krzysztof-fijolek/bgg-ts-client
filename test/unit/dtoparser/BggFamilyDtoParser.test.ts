import * as fs from 'fs';
import * as path from 'path';
import { BggFamilyDtoParser } from '../../../src/dto/dtoparser/concrete/BggFamilyDtoParser';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';

describe('BggFamilyDtoParser', () => {
  let parser: BggFamilyDtoParser;
  let xmlParser: XmlResponseParser;
  let xml: string;

  beforeAll(() => {
    xml = fs.readFileSync(
      path.join(__dirname, '../__fixtures__/response_family_8374.xml'),
      'utf-8',
    );
  });

  beforeEach(() => {
    parser = new BggFamilyDtoParser();
    xmlParser = new XmlResponseParser();
  });

  it('parses the family with id, type, name, links', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(out.length).toBeGreaterThan(0);
    const f = out[0];
    expect(typeof f.id).toBe('number');
    expect(f.id).toBe(8374);
    expect(f.type).toBe('boardgamefamily');
    expect(f.name.type).toBe('primary');
    expect(typeof f.name.value).toBe('string');
    expect(Array.isArray(f.links)).toBe(true);
    expect(f.links.length).toBeGreaterThan(0);
  });

  it('parses each link with id (number), value, and inbound (boolean)', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const link = out[0].links[0];
    expect(typeof link.id).toBe('number');
    expect(typeof link.value).toBe('string');
    expect(typeof link.inbound).toBe('boolean');
  });

  it('produces extras object on family', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(typeof out[0].extras).toBe('object');
  });
});
