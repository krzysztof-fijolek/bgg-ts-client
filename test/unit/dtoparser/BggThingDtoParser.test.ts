import * as fs from 'fs';
import * as path from 'path';
import { BggThingDtoParser } from '../../../src/dto/dtoparser/concrete/BggThingDtoParser';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';

function loadFixture(filename: string): string {
  const raw = fs.readFileSync(
    path.join(__dirname, '../__fixtures__', filename),
    'utf-8',
  );
  const idx = raw.indexOf('<?xml');
  return idx >= 0 ? raw.slice(idx) : raw;
}

describe('BggThingDtoParser', () => {
  let parser: BggThingDtoParser;
  let xmlParser: XmlResponseParser;

  beforeEach(() => {
    parser = new BggThingDtoParser();
    xmlParser = new XmlResponseParser();
  });

  describe('basic fixture (response_thing_174430.xml)', () => {
    let xml: string;

    beforeAll(() => {
      xml = loadFixture('response_thing_174430.xml');
    });

    it('parses id, type, primary name, year and player ranges as correct types', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      expect(out.length).toBeGreaterThan(0);
      const item = out[0];
      expect(item.id).toBe(174430);
      expect(typeof item.id).toBe('number');
      expect(item.type).toBe('boardgame');
      expect(item.yearpublished).toBe(2017);
      expect(typeof item.yearpublished).toBe('number');
      expect(item.minplayers).toBe(1);
      expect(item.maxplayers).toBe(4);
      expect(item.minplaytime).toBe(60);
      expect(item.maxplaytime).toBe(120);
      expect(item.playingtime).toBe(120);
      expect(item.minage).toBe(14);
    });

    it('names array contains exactly one primary and 6 alternates', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const item = out[0];
      expect(Array.isArray(item.names)).toBe(true);
      expect(item.names).toHaveLength(7);
      const primary = item.names.filter((n) => n.type === 'primary');
      const alternates = item.names.filter((n) => n.type === 'alternate');
      expect(primary).toHaveLength(1);
      expect(primary[0].value).toBe('Gloomhaven');
      expect(alternates).toHaveLength(6);
    });

    it('alternateNames is a string[] derived from names of type alternate', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const item = out[0];
      expect(Array.isArray(item.alternateNames)).toBe(true);
      expect(item.alternateNames).toHaveLength(6);
      item.alternateNames.forEach((n) => expect(typeof n).toBe('string'));
      expect(item.alternateNames).not.toContain('Gloomhaven');
    });

    it('description is decoded — no raw &amp; entities remain', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const desc = out[0].description;
      expect(typeof desc).toBe('string');
      expect(desc).not.toMatch(/&amp;/);
      // fxp v4 decodes &amp; → &, so &amp;ldquo; becomes &ldquo; in output
      // numeric char refs like &#10; may survive — we only assert &amp; is gone
      expect(desc).toContain('Gloomhaven');
    });

    it('thumbnail and image are strings', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const item = out[0];
      expect(typeof item.thumbnail).toBe('string');
      expect(item.thumbnail).toMatch(/^https?:\/\//);
      expect(typeof item.image).toBe('string');
      expect(item.image).toMatch(/^https?:\/\//);
    });

    it('polls has 3 entries: suggested_numplayers, suggested_playerage, language_dependence', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const polls = out[0].polls;
      expect(Array.isArray(polls)).toBe(true);
      expect(polls).toHaveLength(3);
      const names = polls.map((p) => p.name);
      expect(names).toContain('suggested_numplayers');
      expect(names).toContain('suggested_playerage');
      expect(names).toContain('language_dependence');
    });

    it('suggested_numplayers poll contains a "4+" numplayers result', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const numPlayersPoll = out[0].polls.find((p) => p.name === 'suggested_numplayers');
      expect(numPlayersPoll).toBeDefined();
      if (numPlayersPoll && numPlayersPoll.name === 'suggested_numplayers') {
        const fourPlus = numPlayersPoll.results.find((r) => r.numplayers === '4+');
        expect(fourPlus).toBeDefined();
        expect(fourPlus?.results.length).toBeGreaterThan(0);
      }
    });

    it('links is an array with non-inbound entries', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const links = out[0].links;
      expect(Array.isArray(links)).toBe(true);
      expect(links.length).toBeGreaterThan(0);
      // All basic fixture links are non-inbound (inbound attr absent → undefined)
      const nonInbound = links.filter((l) => l.inbound === undefined || l.inbound === false);
      expect(nonInbound.length).toBeGreaterThan(0);
      // Verify link shapes
      const first = links[0];
      expect(typeof first.type).toBe('string');
      expect(typeof first.id).toBe('number');
      expect(typeof first.value).toBe('string');
    });

    it('statistics, videos, comments, marketplace, and pollSummary are undefined for basic fixture', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const item = out[0];
      expect(item.statistics).toBeUndefined();
      expect(item.videos).toBeUndefined();
      expect(item.comments).toBeUndefined();
      expect(item.marketplace).toBeUndefined();
      expect(item.pollSummary).toBeUndefined();
    });

    it('extras is an object on every item', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      out.forEach((item) => {
        expect(typeof item.extras).toBe('object');
        expect(item.extras).not.toBeNull();
      });
    });
  });

  describe('withallrequestoptions fixture (response_thing_174430_withallrequestoptions.xml)', () => {
    let xml: string;

    beforeAll(() => {
      xml = loadFixture('response_thing_174430_withallrequestoptions.xml');
    });

    it('statistics is parsed: usersrated and average are numbers, ranks is non-empty array', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      expect(out.length).toBeGreaterThan(0);
      const stats = out[0].statistics;
      expect(stats).toBeDefined();
      expect(typeof stats!.usersrated).toBe('number');
      expect(stats!.usersrated).toBeGreaterThan(0);
      expect(typeof stats!.average).toBe('number');
      expect(stats!.average).toBeGreaterThan(0);
      expect(Array.isArray(stats!.ranks)).toBe(true);
      expect(stats!.ranks.length).toBeGreaterThan(0);
    });

    it('statistics ranks entries have typed fields', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const rank = out[0].statistics!.ranks[0];
      expect(typeof rank.type).toBe('string');
      expect(typeof rank.id).toBe('number');
      expect(typeof rank.name).toBe('string');
      expect(typeof rank.value).toBe('number');
    });

    it('videos is parsed: at least one entry with numeric id, string title, and Date postdate', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const videos = out[0].videos;
      expect(videos).toBeDefined();
      expect(Array.isArray(videos)).toBe(true);
      expect(videos!.length).toBeGreaterThan(0);
      const v = videos![0];
      expect(typeof v.id).toBe('number');
      expect(typeof v.title).toBe('string');
      // postdate is a Date parsed from RFC2822-like format
      expect(v.postdate instanceof Date).toBe(true);
    });

    it('comments is parsed: totalitems and page are numbers, items is an array', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const comments = out[0].comments;
      expect(comments).toBeDefined();
      expect(typeof comments!.totalitems).toBe('number');
      expect(comments!.totalitems).toBeGreaterThan(0);
      expect(typeof comments!.page).toBe('number');
      expect(Array.isArray(comments!.items)).toBe(true);
      expect(comments!.items.length).toBeGreaterThan(0);
    });

    it('versions is parsed when <versions> child is present; each version has typed scalar fields and links', async () => {
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const versions = out[0].versions;
      expect(versions).toBeDefined();
      expect(Array.isArray(versions)).toBe(true);
      expect(versions!.length).toBeGreaterThan(0);
      const v = versions![0];
      expect(typeof v.id).toBe('number');
      expect(typeof v.type).toBe('string');
      expect(['string', 'undefined']).toContain(typeof v.name);
      if (v.yearpublished !== undefined) expect(typeof v.yearpublished).toBe('number');
      if (v.width !== undefined) expect(typeof v.width).toBe('number');
      if (v.weight !== undefined) expect(typeof v.weight).toBe('number');
      expect(Array.isArray(v.links)).toBe(true);
    });

    it('links are present and all have correct shape with inbound as boolean or undefined', async () => {
      // Note: in this fixture, inbound="true" links only appear inside <versions> sub-items,
      // not at the top-level item's <link> elements. So inbound is undefined for all top-level links.
      const out = parser.parse(await xmlParser.parseResponse(xml));
      const links = out[0].links;
      expect(Array.isArray(links)).toBe(true);
      expect(links.length).toBeGreaterThan(0);
      // mapLink correctly parses inbound as boolean when present
      links.forEach((l) => {
        expect(['string', 'undefined']).toContain(typeof l.type);
        if (l.inbound !== undefined) {
          expect(typeof l.inbound).toBe('boolean');
        }
      });
    });
  });
});
