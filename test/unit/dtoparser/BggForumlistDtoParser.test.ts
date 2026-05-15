import * as fs from 'fs';
import * as path from 'path';
import { BggForumlistDtoParser } from '../../../src/dto/dtoparser/concrete/BggForumlistDtoParser';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';

describe('BggForumlistDtoParser', () => {
  let parser: BggForumlistDtoParser;
  let xmlParser: XmlResponseParser;
  let xml: string;

  beforeAll(() => {
    xml = fs.readFileSync(
      path.join(__dirname, '../__fixtures__/response_forumlist_227002_thing.xml'),
      'utf-8',
    );
  });

  beforeEach(() => {
    parser = new BggForumlistDtoParser();
    xmlParser = new XmlResponseParser();
  });

  it('parses the forumlist with type, id, and forums array', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(out).toHaveLength(1);
    const list = out[0];
    expect(list.type).toBe('thing');
    expect(typeof list.id).toBe('number');
    expect(list.id).toBe(227002);
    expect(Array.isArray(list.forums)).toBe(true);
    expect(list.forums.length).toBeGreaterThan(0);
  });

  it('coerces forum-level fields to expected types', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const f = out[0].forums[0];
    expect(typeof f.id).toBe('number');
    expect(typeof f.numthreads).toBe('number');
    expect(typeof f.numposts).toBe('number');
    expect(typeof f.noposting).toBe('boolean');
    expect(f.lastpostdate instanceof Date).toBe(true);
  });

  it('produces undefined lastpostdate when XML has empty string', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    // The fixture has at least one forum with lastpostdate=""
    const empties = out[0].forums.filter((f) => f.lastpostdate === undefined);
    expect(empties.length).toBeGreaterThan(0);
  });

  it('produces extras object on forumlist and on each forum', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(typeof out[0].extras).toBe('object');
    out[0].forums.forEach((f) => expect(typeof f.extras).toBe('object'));
  });
});
