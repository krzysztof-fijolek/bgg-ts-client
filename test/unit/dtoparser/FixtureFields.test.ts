import * as fs from 'fs';
import * as path from 'path';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';
import { BggThingDtoParser } from '../../../src/dto/dtoparser/concrete/BggThingDtoParser';
import { BggCollectionDtoParser } from '../../../src/dto/dtoparser/concrete/BggCollectionDtoParser';
import { BggGuildDtoParser } from '../../../src/dto/dtoparser/concrete/BggGuildDtoParser';
import { BggPlayDtoParser } from '../../../src/dto/dtoparser/concrete/BggPlaysDtoParser';
import { BggUserDtoParser } from '../../../src/dto/dtoparser/concrete/BggUserDtoParser';
import { BggThreadDtoParser } from '../../../src/dto/dtoparser/concrete/BggThreadDtoParser';
import { BggForumDtoParser } from '../../../src/dto/dtoparser/concrete/BggForumDtoParser';
import { BggForumlistDtoParser } from '../../../src/dto/dtoparser/concrete/BggForumlistDtoParser';
import { BggFamilyDtoParser } from '../../../src/dto/dtoparser/concrete/BggFamilyDtoParser';
import { BggSearchDtoParser } from '../../../src/dto/dtoparser/concrete/BggSearchDtoParser';
import { BggHotDtoParser } from '../../../src/dto/dtoparser/concrete/BggHotDtoParser';
import type { BggPollDto } from '../../../src';

/**
 * DTO fields checked against real BGG fixtures run through the real XML
 * parser. Hand-built raw nodes hid these bugs: the parser's ARRAY_ELEMENTS
 * turn `results`, `link` and `comment` into arrays.
 */
const fx = (n: string) => fs.readFileSync(path.join(__dirname, '../__fixtures__', n), 'utf-8');
const parseXml = (xml: string) => new XmlResponseParser().parseResponse(xml);

const things = async (file: string) => new BggThingDtoParser().parse(await parseXml(fx(file)));

const poll = <N extends BggPollDto['name']>(polls: BggPollDto[], name: N) =>
  polls.find((p) => p.name === name) as Extract<BggPollDto, { name: N }>;

describe('thing polls from real fixtures', () => {
  it('suggested_playerage keeps every <result> (response_thing_174430.xml)', async () => {
    const [game] = await things('response_thing_174430.xml');
    const age = poll(game.polls, 'suggested_playerage');
    expect(age.totalvotes).toBe(258);
    expect(age.results.length).toBe(12);
    expect(age.results[0]).toEqual({ value: '2', numvotes: 4 });
    expect(age.results.find((r) => r.value === '10')).toEqual({ value: '10', numvotes: 39 });
    for (const r of age.results) {
      expect(typeof r.value).toBe('string');
      expect(typeof r.numvotes).toBe('number');
    }
  });

  it('language_dependence keeps its five levels (response_thing_174430.xml)', async () => {
    const [game] = await things('response_thing_174430.xml');
    const lang = poll(game.polls, 'language_dependence');
    expect(lang.results.map((r) => r.level)).toEqual([1, 2, 3, 4, 5]);
    expect(lang.results[3]).toEqual({
      level: 4,
      value: 'Extensive use of text - massive conversion needed to be playable',
      numvotes: 41,
    });
  });

  it('every poll result has its values in the all-options fixture', async () => {
    const [game] = await things('response_thing_174430_withallrequestoptions.xml');
    const age = poll(game.polls, 'suggested_playerage');
    const lang = poll(game.polls, 'language_dependence');
    expect(age.results.length).toBeGreaterThan(1);
    expect(lang.results.length).toBe(5);
    for (const r of [...age.results, ...lang.results]) {
      expect(r.value).toBeDefined();
      expect(r.numvotes).toBeDefined();
    }
  });

  it('a poll with no <results> yields no results rather than one empty entry', async () => {
    const [game] = new BggThingDtoParser().parse(await parseXml(
      '<items><item type="boardgame" id="1"><poll name="suggested_playerage" title="A" totalvotes="0"></poll>' +
      '<poll name="language_dependence" title="L" totalvotes="0"><results/></poll></item></items>',
    ));
    expect(poll(game.polls, 'suggested_playerage').results).toEqual([]);
    expect(poll(game.polls, 'language_dependence').results).toEqual([]);
  });
});

describe('thing marketplace from the all-options fixture', () => {
  it('fills listdate (RFC 2822) and link on every listing', async () => {
    const [game] = await things('response_thing_174430_withallrequestoptions.xml');
    const market = game.marketplace!;
    expect(market.length).toBe(142);
    expect(market[0].listdate).toEqual(new Date('2017-02-25T07:28:00Z'));
    expect(market[0].link).toEqual({
      href: 'https://boardgamegeek.com/geekmarket/product/1145418',
      title: 'marketlisting',
    });
    for (const listing of market) {
      expect(listing.listdate).toBeInstanceOf(Date);
      expect(typeof listing.link.href).toBe('string');
      expect(typeof listing.link.title).toBe('string');
    }
  });

  it('an empty notes attribute is undefined, not ""', async () => {
    const [game] = await things('response_thing_174430_withallrequestoptions.xml');
    expect(game.marketplace![1].notes).toBeUndefined();
  });
});

describe('collection comment from real fixtures', () => {
  it.each([
    ['response_collection.xml', 2],
    ['response_collection_withconditiontext.xml', 84],
    ['response_collection_withoriginalname.xml', 1],
  ])('%s: every <comment> reaches the DTO', async (file, count) => {
    const out = new BggCollectionDtoParser().parse(await parseXml(fx(file)));
    const comments = out.items.map((i) => i.comment).filter((c) => c !== undefined);
    expect(comments).toHaveLength(count);
    for (const c of comments) expect(typeof c).toBe('string');
  });

  it('keeps the comment text', async () => {
    const out = new BggCollectionDtoParser().parse(await parseXml(fx('response_collection.xml')));
    expect(out.items.some((i) => i.comment?.startsWith('Tactical deep rpg'))).toBe(true);
  });
});

describe('empty values are undefined, never "" (contract §1.8.3)', () => {
  it('guild location with empty elements (response_guild_with_members.xml)', async () => {
    const [guild] = new BggGuildDtoParser().parse(await parseXml(fx('response_guild_with_members.xml')));
    expect(guild.location).toEqual({
      addr1: undefined,
      addr2: undefined,
      city: undefined,
      stateorprovince: undefined,
      postalcode: undefined,
      country: undefined,
    });
  });

  it('empty thumbnail, image and description on a thing', async () => {
    const [game] = new BggThingDtoParser().parse(await parseXml(
      '<items><item type="boardgame" id="1"><thumbnail/><image></image><description></description></item></items>',
    ));
    expect(game.thumbnail).toBeUndefined();
    expect(game.image).toBeUndefined();
    expect(game.description).toBeUndefined();
  });

  /** Every string leaf of a DTO, with its path. `extras` is best-effort and not covered. */
  function emptyStrings(value: unknown, at = '$', out: string[] = []): string[] {
    if (typeof value === 'string') {
      if (value.trim() === '') out.push(at);
    } else if (Array.isArray(value)) {
      value.forEach((v, i) => emptyStrings(v, `${at}[${i}]`, out));
    } else if (value && typeof value === 'object' && !(value instanceof Date)) {
      for (const [k, v] of Object.entries(value)) if (k !== 'extras') emptyStrings(v, `${at}.${k}`, out);
    }
    return out;
  }

  it.each([
    ['response_thing_174430.xml', BggThingDtoParser],
    ['response_thing_174430_withallrequestoptions.xml', BggThingDtoParser],
    ['response_thing_174430_withallrequestoptions_withmissings.xml', BggThingDtoParser],
    ['response_thing_multipleids.xml', BggThingDtoParser],
    ['response_thing_no_versions.xml', BggThingDtoParser],
    ['response_family_8374.xml', BggFamilyDtoParser],
    ['response_collection.xml', BggCollectionDtoParser],
    ['response_collection_withconditiontext.xml', BggCollectionDtoParser],
    ['response_collection_withoriginalname.xml', BggCollectionDtoParser],
    ['response_guild_with_members.xml', BggGuildDtoParser],
    ['response_play.xml', BggPlayDtoParser],
    ['response_user.xml', BggUserDtoParser],
    ['response_thread_1082079.xml', BggThreadDtoParser],
    ['response_forum_19_page1.xml', BggForumDtoParser],
    ['response_forumlist_227002_thing.xml', BggForumlistDtoParser],
    ['response_search_gloom.xml', BggSearchDtoParser],
    ['response_hotitems_boardgame.xml', BggHotDtoParser],
  ] as const)('%s has no empty-string field', async (file, Parser) => {
    const raw = fx(file);
    const xml = raw.slice(Math.max(0, raw.indexOf('<?xml')));
    const dto = new (Parser as any)().parse(await parseXml(xml));
    expect(emptyStrings(dto)).toEqual([]);
  });
});
