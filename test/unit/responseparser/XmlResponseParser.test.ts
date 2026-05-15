import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';
import { BggApiError } from '../../../src/errors';

describe('XmlResponseParser (fast-xml-parser v4)', () => {
  let parser: XmlResponseParser;

  beforeEach(() => {
    parser = new XmlResponseParser();
  });

  it('parses simple element with attribute using @_ prefix', async () => {
    const xml = `<items termsofuse="https://x"><item id="1"/></items>`;
    const result = await parser.parseResponse(xml);
    expect(result).toBeDefined();
    expect(result.items).toBeDefined();
  });

  it('decodes HTML entities in text content', async () => {
    const xml = `<items><item><name>R&amp;D</name></item></items>`;
    const result = await parser.parseResponse(xml);
    const json = JSON.stringify(result);
    expect(json).toContain('R&D');
    expect(json).not.toContain('R&amp;D');
  });

  it('preserves numeric-looking strings as strings (no auto-coerce)', async () => {
    const xml = `<thing id="174430"><yearpublished value="2017"/></thing>`;
    const result = await parser.parseResponse(xml);
    const json = JSON.stringify(result);
    expect(json).toMatch(/"@_value":"2017"|"value":"2017"/);
  });

  it('throws BggApiError when payload is a BGG <errors> envelope', async () => {
    const xml = `<errors><error><message>Invalid object</message></error></errors>`;
    await expect(parser.parseResponse(xml)).rejects.toThrow(BggApiError);
  });
});
