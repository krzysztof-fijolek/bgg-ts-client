import * as fs from 'fs';
import * as path from 'path';
import { BggPlayDtoParser } from '../../../src/dto/dtoparser/concrete/BggPlaysDtoParser';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';

describe('BggPlayDtoParser', () => {
  let parser: BggPlayDtoParser;
  let xmlParser: XmlResponseParser;
  let xml: string;

  beforeAll(() => {
    xml = fs.readFileSync(
      path.join(__dirname, '../__fixtures__/response_play.xml'),
      'utf-8',
    );
  });

  beforeEach(() => {
    parser = new BggPlayDtoParser();
    xmlParser = new XmlResponseParser();
  });

  it('parses wrapper-level metadata (username, userid, total, page, termsofuse)', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(typeof out.username).toBe('string');
    expect(typeof out.userid).toBe('number');
    expect(typeof out.total).toBe('number');
    expect(typeof out.page).toBe('number');
    expect(Array.isArray(out.plays)).toBe(true);
  });

  it('parses a play with id, ISO date, length, location', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(out.plays).toHaveLength(1);
    const p = out.plays[0];
    expect(typeof p.id).toBe('number');
    expect(p.id).toBe(57445284);
    expect(p.date instanceof Date).toBe(true);
    expect(typeof p.length).toBe('number');
    expect(p.length).toBe(180);
    expect(p.location).toBe('Italy');
  });

  it('parses incomplete and nowinstats as booleans', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const p = out.plays[0];
    expect(typeof p.incomplete).toBe('boolean');
    expect(typeof p.nowinstats).toBe('boolean');
    expect(p.incomplete).toBe(false);
    expect(p.nowinstats).toBe(false);
  });

  it('parses item subobject with numeric objectid', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const it = out.plays[0].item;
    expect(it.name).toBe('Mistfall');
    expect(it.objecttype).toBe('thing');
    expect(typeof it.objectid).toBe('number');
    expect(it.objectid).toBe(168274);
  });

  it('parses players with booleans for new/win and numeric rating', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(Array.isArray(out.plays[0].players)).toBe(true);
    const player = out.plays[0].players[0];
    expect(player.username).toBe('fake');
    expect(typeof player.userid).toBe('number');
    expect(typeof player.new).toBe('boolean');
    expect(typeof player.win).toBe('boolean');
    expect(typeof player.rating).toBe('number');
    expect(player.score).toBe('1');
  });

  it('parses comments text', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(typeof out.plays[0].comments).toBe('string');
    expect(out.plays[0].comments).toContain('first comment line');
  });

  it('produces extras object on play and on each player', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(typeof out.plays[0].extras).toBe('object');
    out.plays[0].players.forEach((p) => expect(typeof p.extras).toBe('object'));
  });
});
