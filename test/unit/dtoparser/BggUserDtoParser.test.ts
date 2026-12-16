import * as fs from 'fs';
import * as path from 'path';
import { BggUserDtoParser } from '../../../src/dto/dtoparser/concrete/BggUserDtoParser';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';

describe('BggUserDtoParser', () => {
  let parser: BggUserDtoParser;
  let xmlParser: XmlResponseParser;
  let xml: string;

  beforeAll(() => {
    xml = fs.readFileSync(
      path.join(__dirname, '../__fixtures__/response_user.xml'),
      'utf-8',
    );
  });

  beforeEach(() => {
    parser = new BggUserDtoParser();
    xmlParser = new XmlResponseParser();
  });

  it('parses basic user identity', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(out).toHaveLength(1);
    const u = out[0];
    expect(typeof u.id).toBe('number');
    expect(u.id).toBe(1236367);
    expect(u.name).toBe('mattiabanned');
  });

  it('coerces yearregistered to number and lastlogin to Date', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const u = out[0];
    expect(typeof u.yearregistered).toBe('number');
    expect(u.yearregistered).toBe(2016);
    expect(u.lastlogin instanceof Date).toBe(true);
  });

  it('returns undefined for empty profile fields', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const u = out[0];
    expect(u.country).toBeUndefined();
    expect(u.stateorprovince).toBeUndefined();
    expect(u.webaddress).toBeUndefined();
  });

  it('returns undefined for absent buddies/guilds/top/hot', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const u = out[0];
    expect(u.buddies).toBeUndefined();
    expect(u.guilds).toBeUndefined();
    expect(u.top).toBeUndefined();
    expect(u.hot).toBeUndefined();
  });

  it('produces extras object on user', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(typeof out[0].extras).toBe('object');
  });

  it('drops buddies, guilds and top/hot items that lack a required field instead of emitting ""', async () => {
    const raw = `<user id="1" name="u" termsofuse="x">
      <buddies total="3" page="1"><buddy id="10" name="a"/><buddy id="11" name=""/><buddy name="nobody"/></buddies>
      <guilds total="2" page="1"><guild id="20" name="g"/><guild id="21"/></guilds>
      <top domain="boardgame"><item rank="1" type="thing" id="30" name="t"/><item rank="2" type="thing" id="31"/><item rank="3" id="32" name="n"/></top>
      <hot domain="boardgame"><item rank="1" type="thing" id="40" name="h"/><item type="thing" id="41" name="h2"/></hot>
    </user>`;
    const [u] = parser.parse(await xmlParser.parseResponse(raw));
    expect(u.buddies).toEqual([{ id: 10, name: 'a' }]);
    expect(u.guilds).toEqual([{ id: 20, name: 'g' }]);
    expect(u.top).toEqual([{ id: 30, rank: 1, type: 'thing', name: 't' }]);
    expect(u.hot).toEqual([{ id: 40, rank: 1, type: 'thing', name: 'h' }]);
  });
});
