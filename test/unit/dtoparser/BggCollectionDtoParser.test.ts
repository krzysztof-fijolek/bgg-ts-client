import * as fs from 'fs';
import * as path from 'path';
import { BggCollectionDtoParser } from '../../../src/dto/dtoparser/concrete/BggCollectionDtoParser';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';

function loadFixture(filename: string): string {
  const raw = fs.readFileSync(
    path.join(__dirname, '../__fixtures__', filename),
    'utf-8',
  );
  const idx = raw.indexOf('<?xml');
  return idx >= 0 ? raw.slice(idx) : raw;
}

describe('BggCollectionDtoParser', () => {
  let parser: BggCollectionDtoParser;
  let xmlParser: XmlResponseParser;
  let xml: string;

  beforeAll(() => {
    xml = loadFixture('response_collection.xml');
  });

  beforeEach(() => {
    parser = new BggCollectionDtoParser();
    xmlParser = new XmlResponseParser();
  });

  it('parses wrapper-level metadata (totalitems, pubdate, termsofuse)', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(typeof out.totalitems).toBe('number');
    expect(out.totalitems).toBeGreaterThan(0);
    expect(out.pubdate instanceof Date).toBe(true);
    expect(typeof out.termsofuse).toBe('string');
    expect(Array.isArray(out.items)).toBe(true);
  });

  it('parses items with numeric objectid and collid', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    expect(out.items.length).toBeGreaterThan(0);
    const it = out.items[0];
    expect(typeof it.objectid).toBe('number');
    expect(typeof it.collid).toBe('number');
    expect(it.objecttype).toBe('thing');
    expect(it.subtype).toBe('boardgame');
  });

  it('parses name as plain string and exposes nameSortindex separately', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const it = out.items[0];
    expect(typeof it.name).toBe('string');
    expect(it.name).toBe('Caverna: The Cave Farmers');
    expect(typeof it.nameSortindex).toBe('number');
    expect(it.nameSortindex).toBe(1);
  });

  it('parses yearpublished and numplays as numbers', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const it = out.items[0];
    expect(typeof it.yearpublished).toBe('number');
    expect(it.yearpublished).toBe(2013);
    expect(typeof it.numplays).toBe('number');
    expect(it.numplays).toBe(0);
  });

  it('parses status booleans, wishlistpriority number, lastmodified BGG-local Date', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const s = out.items[0].status;
    expect(typeof s.own).toBe('boolean');
    expect(s.own).toBe(false);
    expect(typeof s.wishlist).toBe('boolean');
    expect(s.wishlist).toBe(true);
    expect(typeof s.wishlistpriority).toBe('number');
    expect(s.wishlistpriority).toBe(4);
    expect(s.lastmodified instanceof Date).toBe(true);
  });

  it('produces extras object on each item', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    out.items.forEach((i) => expect(typeof i.extras).toBe('object'));
  });

  it('parses originalname when present', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const claim2 = out.items.find((i) => i.objectid === 249763);
    expect(claim2).toBeDefined();
    expect(claim2!.originalname).toBe('Claim 2');
  });

  it('parses wishlistcomment when present', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const withWishlist = out.items.find((i) => typeof i.wishlistcomment === 'string');
    expect(withWishlist).toBeDefined();
    expect(withWishlist!.wishlistcomment).toBe('wishlist comment');
  });

  it('parses wantpartslist when present', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const mistfall = out.items.find((i) => i.objectid === 168274);
    expect(mistfall).toBeDefined();
    expect(mistfall!.wantpartslist).toBe('test want parts');
  });

  it('leaves originalname/wishlistcomment/wantpartslist/haspartslist/conditiontext undefined when absent', async () => {
    const out = parser.parse(await xmlParser.parseResponse(xml));
    const gloomhaven = out.items.find((i) => i.objectid === 174430);
    expect(gloomhaven).toBeDefined();
    expect(gloomhaven!.originalname).toBeUndefined();
    expect(gloomhaven!.wishlistcomment).toBeUndefined();
    expect(gloomhaven!.wantpartslist).toBeUndefined();
    expect(gloomhaven!.haspartslist).toBeUndefined();
    expect(gloomhaven!.conditiontext).toBeUndefined();
  });

  describe('withconditiontext fixture (response_collection_withconditiontext.xml)', () => {
    let xmlCt: string;

    beforeAll(() => {
      xmlCt = loadFixture('response_collection_withconditiontext.xml');
    });

    it('parses conditiontext when present', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xmlCt));
      const withCondition = out.items.find((i) => typeof i.conditiontext === 'string');
      expect(withCondition).toBeDefined();
      expect(typeof withCondition!.conditiontext).toBe('string');
      expect(withCondition!.conditiontext!.length).toBeGreaterThan(0);
    });

    it('parses stats with typed scalar fields and rating sub-fields', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xmlCt));
      const withStats = out.items.find((i) => i.stats !== undefined);
      expect(withStats).toBeDefined();
      const stats = withStats!.stats!;
      expect(typeof stats.minplayers).toBe('number');
      expect(typeof stats.maxplayers).toBe('number');
      expect(typeof stats.minplaytime).toBe('number');
      expect(typeof stats.maxplaytime).toBe('number');
      expect(typeof stats.playingtime).toBe('number');
      expect(typeof stats.numowned).toBe('number');
      expect(typeof stats.rating.value).toBe('number');
      expect(typeof stats.rating.usersrated).toBe('number');
      expect(typeof stats.rating.average).toBe('number');
      expect(typeof stats.rating.bayesaverage).toBe('number');
      expect(typeof stats.rating.stddev).toBe('number');
      expect(typeof stats.rating.median).toBe('number');
    });

    it('parses stats rating.ranks as a non-empty array of typed entries', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xmlCt));
      const withStats = out.items.find((i) => i.stats !== undefined);
      const ranks = withStats!.stats!.rating.ranks;
      expect(Array.isArray(ranks)).toBe(true);
      expect(ranks.length).toBeGreaterThan(0);
      const r = ranks[0];
      expect(typeof r.type).toBe('string');
      expect(typeof r.id).toBe('number');
      expect(typeof r.name).toBe('string');
      expect(typeof r.friendlyname).toBe('string');
      expect(typeof r.value).toBe('number');
      expect(typeof r.bayesaverage).toBe('number');
    });
  });
});
