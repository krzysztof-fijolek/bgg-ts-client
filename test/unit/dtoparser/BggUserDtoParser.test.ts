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
});
