import * as fs from 'fs';
import * as path from 'path';
import { BggGuildDtoParser } from '../../../src/dto/dtoparser/concrete/BggGuildDtoParser';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';

describe('BggGuildDtoParser', () => {
  let parser: BggGuildDtoParser;
  let xmlParser: XmlResponseParser;
  let xml: string;

  beforeAll(() => {
    xml = fs.readFileSync(
      path.join(__dirname, '../__fixtures__/response_guild_with_members.xml'),
      'utf-8',
    );
  });

  beforeEach(() => {
    parser = new BggGuildDtoParser();
    xmlParser = new XmlResponseParser();
  });

  it('parses the guild with id, name, RFC2822 created date', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(out).toHaveLength(1);
    const g = out[0];
    expect(typeof g.id).toBe('number');
    expect(g.id).toBe(1303);
    expect(typeof g.name).toBe('string');
    expect(g.created instanceof Date).toBe(true);
  });

  it('parses guild text fields and location object', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const g = out[0];
    expect(typeof g.category).toBe('string');
    expect(typeof g.website).toBe('string');
    expect(typeof g.manager).toBe('string');
    expect(typeof g.description).toBe('string');
    expect(typeof g.location).toBe('object');
  });

  it('parses members with count, page, and user list with Date date', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const m = out[0].members!;
    expect(typeof m.count).toBe('number');
    expect(m.count).toBe(16974);
    expect(typeof m.page).toBe('number');
    expect(m.page).toBe(1);
    expect(Array.isArray(m.users)).toBe(true);
    expect(m.users.length).toBeGreaterThan(0);
    const u = m.users[0];
    expect(typeof u.name).toBe('string');
    expect(u.date instanceof Date).toBe(true);
  });

  it('produces extras object on guild', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(typeof out[0].extras).toBe('object');
  });

  it('drops members without a name instead of emitting ""', async () => {
    const raw = `<guild id="1" name="g" created="Sat, 15 Jan 2022 17:12:38 +0000" termsofuse="x">
      <members count="2" page="1"><member name="kept" date="Sat, 15 Jan 2022 17:12:38 +0000"/><member name="" date="Sat, 15 Jan 2022 17:12:38 +0000"/></members>
    </guild>`;
    const [g] = parser.parse(await xmlParser.parseResponse(raw));
    expect(g.members!.users.map((u) => u.name)).toEqual(['kept']);
  });
});
