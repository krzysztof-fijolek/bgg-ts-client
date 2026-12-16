import * as fs from 'fs';
import * as path from 'path';
import { BggThingDtoParser } from '../../../src/dto/dtoparser/concrete/BggThingDtoParser';
import { BggPlayDtoParser } from '../../../src/dto/dtoparser/concrete/BggPlaysDtoParser';
import type { BggThingDto, BggPlaysDto } from '../../../src/dto/concrete';
import { XmlResponseParser } from '../../../src/responseparser/concrete/XmlResponseParser';

const load = (name: string) =>
  new XmlResponseParser().parseResponse(
    fs.readFileSync(path.join(__dirname, '../__fixtures__/drift', name), 'utf-8'),
  );

const expectUndefinedKey = (obj: object, key: string) => {
  expect(obj).toHaveProperty([key], undefined);
  expect(Object.keys(obj)).toContain(key);
};

describe('field contract drift', () => {
  let things: BggThingDto[];
  let plays: BggPlaysDto;

  beforeAll(async () => {
    things = new BggThingDtoParser().parse(await load('thing_drift.xml'));
    plays = new BggPlayDtoParser().parse(await load('plays_drift.xml'));
  });

  it('yearpublished value="" becomes undefined', () => {
    expectUndefinedKey(things[0], 'yearpublished');
  });

  it('a negative year stays a number', () => {
    expect(things[1].yearpublished).toBe(-3500);
  });

  it('playingtime present while minplaytime is missing', () => {
    expect(things[0].playingtime).toBe(45);
    expectUndefinedKey(things[0], 'minplaytime');
    expectUndefinedKey(things[0], 'maxplaytime');
  });

  it('<player rating="0"> stays the number 0', () => {
    expect(plays.plays[0].players[0].rating).toBe(0);
  });

  it('<version> without canonicalname gives undefined', () => {
    const v = things[2].versions![0];
    expectUndefinedKey(v, 'canonicalname');
    expect(v.yearpublished).toBe(2001);
  });

  it('<play location> is read from the play node', () => {
    expect(plays.plays[0].location).toBe('Home');
  });

  it('<plays> without username / userid gives undefined', () => {
    expectUndefinedKey(plays, 'username');
    expectUndefinedKey(plays, 'userid');
    expect(plays.total).toBe(1);
  });
});
