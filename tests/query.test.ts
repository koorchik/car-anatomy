// The keys of the addresses' queries as types (src/shell/query.ts): what a page writes is checked by the compiler, and
// what a link brings is checked by sectionQuery(). The addresses themselves are in routes.test.ts.

import { describe, expect, it } from 'vitest';
import { DIFFERS } from '../src/ui/tyres/state.ts';
import { DRIVE_SCENES } from '../src/data/drive-layouts.ts';
import { BRAKE_SCENES } from '../src/data/brakes.ts';
import { SCENES } from '../src/ui/suspensions/scenes.ts';
import { ROAD_SURFACE_IDS } from '../src/vehicle/surface.ts';
import { Router, type RouterWindow } from '../src/shell/router.ts';
import { addressOf, parseRoute, QUERY_KEYS, SECTION_IDS, sectionQuery, type RouteTarget } from '../src/shell/routes.ts';

const at = (hash: string): { win: RouterWindow; router: Router } => {
  const win: RouterWindow = {
    location: { hash, origin: 'https://example.com', pathname: '/', search: '', replace: (url) => void (win.location.hash = url) },
    history: { replaceState: (_data, _unused, url) => void (win.location.hash = url!) },
  };
  return { win, router: new Router(() => win) };
};

describe('what the compiler refuses', () => {
  it('is a key nobody has, a key of another section, and a value off the list', () => {
    const route = parseRoute('#/gearboxes/manual-rwd?m=drive');
    const wrong: RouteTarget[] = [
      // @ts-expect-error: no section has this key
      { section: 'gearboxes', page: 'catalogue', path: [], query: { mode: 'drive' } },
      // @ts-expect-error: the layers are the engines'
      { section: 'gearboxes', page: 'catalogue', path: [], query: { l: 'oil' } },
      // @ts-expect-error: the dyno is a mode of the engines
      { section: 'gearboxes', page: 'catalogue', path: [], query: { m: 'dyno' } },
    ];
    expect(wrong).toHaveLength(3);
    // @ts-expect-error: a misspelt key of an address read
    expect(route.query.mdoe).toBeUndefined();
    const query = sectionQuery('gearboxes', route.query);
    // @ts-expect-error: a value the table does not have
    expect(query.m === 'drvie').toBe(false);
    // @ts-expect-error: a key the section does not have
    expect(query.focus).toBeUndefined();
    const { router } = at('#/gearboxes/manual-rwd');
    // @ts-expect-error: a value off the list
    const change = (): void => router.amend('gearboxes', { m: 'lift' });
    expect(change).not.toThrow();
  });
});

describe('what a link brings', () => {
  it('goes through by the table: strangers are left out, never thrown', () => {
    expect(sectionQuery('gearboxes', parseRoute('#/gearboxes/cvt?m=lift&l=oil&demo=ice&note=x&ret=nowhere&car=none').query)).toEqual({ demo: 'ice', car: 'none' });
    expect(sectionQuery('car', parseRoute('#/car/x?m=drive&road=lap&ret=how-gears').query)).toEqual({ m: 'drive', road: 'lap', ret: 'how-gears' });
    expect(sectionQuery('car', parseRoute('#/car/x?road=moon&ret=car').query)).toEqual({});
    for (const section of SECTION_IDS) expect(sectionQuery(section, {})).toEqual({});
  });

  it('has in the table every value the pages know', () => {
    const values = (key: string, section: (typeof SECTION_IDS)[number]): readonly string[] => QUERY_KEYS.find((k) => k.key === key)!.values![section]!;
    const same = (a: readonly string[], b: readonly string[]): void => expect([...a].sort()).toEqual([...b].sort());
    same(values('g', 'drivetrains'), ROAD_SURFACE_IDS);
    same(values('g', 'tyres'), ROAD_SURFACE_IDS);
    same(values('x', 'tyres'), DIFFERS);
    same(values('s', 'suspensions'), SCENES);
    for (const { id } of DRIVE_SCENES) expect(values('s', 'drivetrains')).toContain(id);
    for (const { id } of BRAKE_SCENES) expect(values('s', 'brakes')).toContain(id);
  });
});

describe('what a page writes', () => {
  it('is without the keys that go', () => {
    expect(addressOf({ section: 'brakes', page: 'catalogue', path: ['fixed'], query: { s: 'heat', g: null, t: undefined } })).toBe('#/brakes/fixed?s=heat');
  });

  it('changes the keys named and leaves the rest where they stand', () => {
    const { router, win } = at('#/tyres/semi?s=water&c=bmw-m3-e30&g=wet&note=x&car=porsche-911-930');
    router.amend('tyres', { c: undefined, g: 'snow', y: 'code' });
    expect(win.location.hash).toBe('#/tyres/semi?s=water&g=snow&note=x&car=porsche-911-930&y=code');
    router.amend('tyres', { car: null });
    expect(win.location.hash).toBe('#/tyres/semi?s=water&g=snow&note=x&y=code');
    // The page left behind while another section loads writes nothing over that section's address.
    router.amend('brakes', { s: 'heat' });
    expect(win.location.hash).toBe('#/tyres/semi?s=water&g=snow&note=x&y=code');
  });
});
