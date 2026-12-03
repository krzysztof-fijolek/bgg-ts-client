import * as fs from 'fs';
import * as path from 'path';
import { BggForumDtoParser } from '../../../src/dto/dtoparser/concrete/BggForumDtoParser';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';

describe('BggForumDtoParser', () => {
  let parser: BggForumDtoParser;
  let xmlParser: XmlResponseParser;
  let xml: string;

  beforeAll(() => {
    xml = fs.readFileSync(
      path.join(__dirname, '../__fixtures__/response_forum_19_page1.xml'),
      'utf-8',
    );
  });

  beforeEach(() => {
    parser = new BggForumDtoParser();
    xmlParser = new XmlResponseParser();
  });

  it('parses the forum root with id, title, and threads array', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(out).toHaveLength(1);
    const f = out[0];
    expect(typeof f.id).toBe('number');
    expect(f.id).toBe(19);
    expect(typeof f.title).toBe('string');
    expect(typeof f.numthreads).toBe('number');
    expect(typeof f.numposts).toBe('number');
    expect(typeof f.noposting).toBe('boolean');
    // The fixture carries BGG's epoch "never" sentinel (contract §1.8.4).
    expect(f.lastpostdate).toBeUndefined();
    expect(Array.isArray(f.threads)).toBe(true);
    expect(f.threads.length).toBeGreaterThan(0);
  });

  it('parses each thread with Date postdate/lastpostdate and numeric numarticles', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const t = out[0].threads[0];
    expect(typeof t.id).toBe('number');
    expect(typeof t.subject).toBe('string');
    expect(typeof t.author).toBe('string');
    expect(typeof t.numarticles).toBe('number');
    expect(t.postdate instanceof Date).toBe(true);
    expect(t.lastpostdate instanceof Date).toBe(true);
  });

  it('produces extras object on forum and on each thread', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(typeof out[0].extras).toBe('object');
    out[0].threads.forEach((t) => expect(typeof t.extras).toBe('object'));
  });
});
