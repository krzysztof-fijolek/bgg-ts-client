import * as fs from 'fs';
import * as path from 'path';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';
import { BggGuildDtoParser } from '../../../src/dto/dtoparser/concrete/BggGuildDtoParser';
import { BggThingDtoParser } from '../../../src/dto/dtoparser/concrete/BggThingDtoParser';
import { BggCollectionDtoParser } from '../../../src/dto/dtoparser/concrete/BggCollectionDtoParser';
import { BggPlayDtoParser } from '../../../src/dto/dtoparser/concrete/BggPlaysDtoParser';
import { BggSearchDtoParser } from '../../../src/dto/dtoparser/concrete/BggSearchDtoParser';
import type {
  BggGuildMemberDto,
  BggGuildMembersDto,
  BggUserListEntryDto,
  BggUserRankedEntryDto,
  BggFamilyDto,
  BggSearchItemDto,
  BggNameDto,
} from '../../../src/dto/concrete';
import type {
  BggGuildMemberDto as RootMember,
  BggGuildMembersDto as RootMembers,
  BggUserListEntryDto as RootListEntry,
  BggUserRankedEntryDto as RootRanked,
} from '../../../src';

const fx = (n: string) => fs.readFileSync(path.join(__dirname, '../__fixtures__', n), 'utf-8');
const parseXml = (xml: string) => new XmlResponseParser().parseResponse(xml);

describe('output contract (task 11b)', () => {
  it('named shapes are exported and structurally compatible', () => {
    const m: BggGuildMemberDto = { name: 'a', date: undefined };
    const ms: BggGuildMembersDto = { count: 1, page: 1, users: [m] };
    const l: BggUserListEntryDto = { id: 1, name: 'x' };
    const r: BggUserRankedEntryDto = { id: 1, rank: 1, type: 't', name: 'x' };
    const rm: RootMember = m; const rms: RootMembers = ms; const rl: RootListEntry = l; const rr: RootRanked = r;
    const fam: Pick<BggFamilyDto, 'name'> = { name: { type: 'primary', sortindex: 1, value: 'v' } as BggNameDto };
    const si: Pick<BggSearchItemDto, 'name'> = fam;
    expect([rm, rms, rl, rr, si]).toHaveLength(5);
  });

  describe('guild', () => {
    it('members is undefined without <members>', async () => {
      const g = new BggGuildDtoParser().parse(
        await parseXml('<guild id="1" name="G" created="Mon, 01 Jan 2018 10:30:00 +0000"><description>d</description></guild>'),
      )[0];
      expect(g.members).toBeUndefined();
      expect(Object.keys(g)).toContain('members');
      for (const k of ['addr1', 'addr2', 'city', 'stateorprovince', 'postalcode', 'country'] as const) {
        expect(g.location[k]).toBeUndefined();
      }
    });

    it('members keeps count, page and users when present', async () => {
      const g = new BggGuildDtoParser().parse(await parseXml(fx('response_guild_with_members.xml')))[0];
      expect(g.members).toBeDefined();
      expect(typeof g.members!.count).toBe('number');
      expect(g.members!.page).toBe(1);
      expect(g.members!.users.length).toBeGreaterThan(0);
      expect(g.members!.users[0].date).toBeInstanceOf(Date);
    });
  });

  describe('polls', () => {
    const thingXml = (extra: string) =>
      `<items><item type="boardgame" id="1"><name type="primary" sortindex="1" value="X"/>` +
      `<poll name="language_dependence" title="L" totalvotes="1"><results><result level="1" value="none" numvotes="1"/></results></poll>` +
      `${extra}</item></items>`;

    it('unknown poll is filtered from polls and collected in extras.poll', async () => {
      const t = new BggThingDtoParser().parse(
        await parseXml(thingXml('<poll name="new_poll" title="N" totalvotes="0"><results/></poll>')),
      )[0];
      expect(t.polls.map((p) => p.name)).toEqual(['language_dependence']);
      expect(t.polls.filter((p) => p.name === 'language_dependence')).toHaveLength(1);
      expect(Array.isArray(t.extras['poll'])).toBe(true);
      expect(t.extras['poll'] as unknown[]).toHaveLength(1);
      expect((t.extras['poll'] as any[])[0]['@_name']).toBe('new_poll');
    });

    it('extras.poll is absent when all polls are known', async () => {
      const t = new BggThingDtoParser().parse(await parseXml(thingXml('')))[0];
      expect(t.extras['poll']).toBeUndefined();
      expect(t.polls).toHaveLength(1);
    });
  });

  describe('wrapper extras', () => {
    it('collection unknown attribute lands in extras', async () => {
      const c = new BggCollectionDtoParser().parse(
        await parseXml('<items totalitems="0" pubdate="Mon, 01 Jan 2018 10:30:00 +0000" newattr="z"></items>'),
      );
      expect(c.extras['@_newattr']).toBe('z');
      expect(c.extras['@_totalitems']).toBeUndefined();
    });

    it('plays unknown attribute and child land in extras', async () => {
      const p = new BggPlayDtoParser().parse(await parseXml('<plays username="u" userid="1" total="0" page="1" newattr="z"><extra/></plays>'));
      expect(p.extras['@_newattr']).toBe('z');
      expect(p.extras).toHaveProperty('extra');
    });

    it('search unknown attribute lands in extras; known keys do not', async () => {
      const s = new BggSearchDtoParser().parse(await parseXml('<items total="0" termsofuse="t" newattr="z"></items>'));
      expect(s.extras['@_newattr']).toBe('z');
      expect(Object.keys(s.extras)).toEqual(['@_newattr']);
    });

    it('extras is {} when nothing unknown', async () => {
      const s = new BggSearchDtoParser().parse(await parseXml(fx('response_search_gloom.xml')));
      expect(s.extras).toEqual({});
    });
  });
});
