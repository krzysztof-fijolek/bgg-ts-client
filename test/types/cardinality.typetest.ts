import type { BggClient, BggThingDto, BggFamilyDto, BggUserDto, BggGuildDto, IThingRequest } from '../../src';

// Compile-only: checked by `yarn typecheck` (tsconfig.typetest.json). Never run by jest.
declare const c: BggClient;
declare const anyId: IThingRequest;

export async function cardinality(): Promise<unknown[]> {
  const t: BggThingDto | undefined = await c.thing.query({ id: 1 });
  const ts: BggThingDto[] = await c.thing.query({ id: [1] });
  const either: BggThingDto | BggThingDto[] | undefined = await c.thing.query(anyId);
  const fam: BggFamilyDto | undefined = await c.family.query({ id: 1 });
  const fams: BggFamilyDto[] = await c.family.query({ id: [1, 2] });
  const u: BggUserDto | undefined = await c.user.query({ name: 'x' });
  const g: BggGuildDto | undefined = await c.guild.query({ id: 1 });

  // @ts-expect-error user resolves to one object, not an array
  const first = (await c.user.query({ name: 'x' }))[0];
  // @ts-expect-error a single id never resolves to an array
  const notArray: BggThingDto[] = await c.thing.query({ id: 1 });
  // @ts-expect-error a single id may resolve to undefined
  const notDefined: BggThingDto = await c.thing.query({ id: 1 });
  // @ts-expect-error an id array never resolves to one object
  const notOne: BggThingDto | undefined = await c.thing.query({ id: [1] });

  // queryWithProgress pages stay arrays.
  await c.thing.queryWithProgress({ id: 1 }, {}, (p) => {
    const page: BggThingDto[] = p.data;
    return page;
  });

  return [t, ts, either, fam, fams, u, g, first, notArray, notDefined, notOne];
}
