import { mapName, mapLink, mapPoll, mapPollSummary } from '../../../src/dto/dtoparser/concrete/subMappers';

describe('mapName', () => {
  it('reads primary name', () => {
    const out = mapName({ '@_type': 'primary', '@_sortindex': '1', '@_value': 'Scythe' });
    expect(out).toEqual({ type: 'primary', sortindex: 1, value: 'Scythe' });
  });
  it('reads alternate name', () => {
    const out = mapName({ '@_type': 'alternate', '@_sortindex': '5', '@_value': 'Other' });
    expect(out.type).toBe('alternate');
    expect(out.sortindex).toBe(5);
  });
});

describe('mapLink', () => {
  it('reads basic link', () => {
    const out = mapLink({ '@_type': 'boardgamecategory', '@_id': '1021', '@_value': 'Economic' });
    expect(out).toEqual({ type: 'boardgamecategory', id: 1021, value: 'Economic', inbound: undefined });
  });
  it('reads inbound link', () => {
    const out = mapLink({ '@_type': 'boardgamefamily', '@_id': '5666', '@_value': 'X', '@_inbound': 'true' });
    expect(out.inbound).toBe(true);
  });
});

describe('mapPoll', () => {
  it('parses suggested_numplayers poll', () => {
    const raw = {
      '@_name': 'suggested_numplayers', '@_title': 'Best With?', '@_totalvotes': '100',
      results: [
        { '@_numplayers': '1', result: [
          { '@_value': 'Best', '@_numvotes': '5' },
          { '@_value': 'Recommended', '@_numvotes': '10' },
        ] },
      ],
    };
    const out = mapPoll(raw)!;
    expect(out.name).toBe('suggested_numplayers');
    expect(out.totalvotes).toBe(100);
    expect((out as any).results[0].numplayers).toBe('1');
    expect((out as any).results[0].results[0]).toEqual({ value: 'Best', numvotes: 5 });
  });
  it('parses suggested_playerage poll', () => {
    const raw = {
      '@_name': 'suggested_playerage', '@_title': 'Min Age?', '@_totalvotes': '50',
      results: { result: [
        { '@_value': '12', '@_numvotes': '30' },
      ] },
    };
    const out = mapPoll(raw)!;
    expect(out.name).toBe('suggested_playerage');
    expect((out as any).results).toEqual([{ value: '12', numvotes: 30 }]);
  });
  it('parses language_dependence poll', () => {
    const raw = {
      '@_name': 'language_dependence', '@_title': 'Lang?', '@_totalvotes': '20',
      results: { result: [
        { '@_level': '1', '@_value': 'No necessary in-game text', '@_numvotes': '10' },
      ] },
    };
    const out = mapPoll(raw)!;
    expect(out.name).toBe('language_dependence');
    expect((out as any).results[0]).toEqual({ level: 1, value: 'No necessary in-game text', numvotes: 10 });
  });
});

describe('mapPollSummary', () => {
  it('reads each <result> as a key/value pair', () => {
    const raw = {
      '@_name': 'suggested_numplayers', '@_title': 'User Suggested',
      result: [
        { '@_name': 'bestwith', '@_value': 'Best with 4 players' },
        { '@_name': 'recommmendedwith', '@_value': 'Recommended with 3-5' },
      ],
    };
    const out = mapPollSummary(raw);
    expect(out.results).toEqual([
      { name: 'bestwith', value: 'Best with 4 players' },
      { name: 'recommmendedwith', value: 'Recommended with 3-5' },
    ]);
  });
});
