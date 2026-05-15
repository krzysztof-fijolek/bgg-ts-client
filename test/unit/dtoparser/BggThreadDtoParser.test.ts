import * as fs from 'fs';
import * as path from 'path';
import { BggThreadDtoParser } from '../../../src/dto/dtoparser/concrete/BggThreadDtoParser';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';

describe('BggThreadDtoParser', () => {
  let parser: BggThreadDtoParser;
  let xmlParser: XmlResponseParser;
  let xml: string;

  beforeAll(() => {
    xml = fs.readFileSync(
      path.join(__dirname, '../__fixtures__/response_thread_1082079.xml'),
      'utf-8',
    );
  });

  beforeEach(() => {
    parser = new BggThreadDtoParser();
    xmlParser = new XmlResponseParser();
  });

  it('parses the thread root with id, subject, link, articles', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(out).toHaveLength(1);
    const t = out[0];
    expect(typeof t.id).toBe('number');
    expect(t.id).toBe(1082079);
    expect(typeof t.subject).toBe('string');
    expect(typeof t.numarticles).toBe('number');
    expect(typeof t.link).toBe('string');
    expect(Array.isArray(t.articles)).toBe(true);
    expect(t.articles.length).toBeGreaterThan(0);
  });

  it('parses each article with Date postdate/editdate and numeric numedits', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const a = out[0].articles[0];
    expect(typeof a.id).toBe('number');
    expect(typeof a.username).toBe('string');
    expect(typeof a.link).toBe('string');
    expect(a.postdate instanceof Date).toBe(true);
    expect(a.editdate instanceof Date).toBe(true);
    expect(typeof a.numedits).toBe('number');
    expect(typeof a.subject).toBe('string');
    expect(typeof a.body).toBe('string');
  });

  it('produces extras object on thread and on each article', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(typeof out[0].extras).toBe('object');
    out[0].articles.forEach((a) => expect(typeof a.extras).toBe('object'));
  });
});
