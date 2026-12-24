// The types of tyre (src/tyres/): the orders and the ratios that tests of tyres found, each surface at its temperatures.
// The published figures are rows of src/data/tyre-tests.ts; a bound named here is wider than any one brand.

import { describe, expect, it } from 'vitest';
import { checkTest, laterStage } from '../src/data/tyre-check.ts';
import { shownTests, TYRE_SOURCES, TYRE_TESTS } from '../src/data/tyre-tests.ts';
import { TYRE_NAMES } from '../src/data/vehicle-names.ts';
import { Celsius } from '../src/shared/units.ts';
import { GRIP_FLOOR } from '../src/tyres/friction.ts';
import { surfaceGrip, surfaceShare, treadTemperature } from '../src/tyres/grip.ts';
import { TYRE_TYPES, type Figure } from '../src/tyres/types.ts';
import { SURFACE_IDS, type SurfaceId } from '../src/vehicle/surface.ts';
import { BRUSH_SLIP_STIFFNESS, STREET_SHARE, TYRE_MU, TYRE_SETS } from '../src/vehicle/tyre-data.ts';
import { TRACK_TYRE_IDS, TYRE_GROUPS, TYRE_IDS, TYRES, type TyreId } from '../src/vehicle/vehicle.ts';
import { documents } from '../scripts/sources/register.ts';
import { originsOf } from '../scripts/sources/figures.ts';
import { filesUnder, reachable, referencesOf } from './import-graph.ts';

const IDS = Object.keys(TYRE_TYPES) as TyreId[];
const onRoad = (id: TyreId, surface: SurfaceId, road: number): number => surfaceGrip(id, surface, treadTemperature(surface, Celsius(road)));
const temperatures = (from: number, to: number, step = 1): number[] => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, k) => from + k * step);

describe('the types against published tests', () => {
  it('stop as the tyres of the TCS did, wet at 7 and 16 °C, dry at 30–36 °C and on snow', () => {
    const rows = TYRE_TESTS.filter((test) => test.source === 'tcs-2022');
    expect(rows).toHaveLength(13);
    for (const row of rows) {
      const { inside, measured, model } = checkTest(row)!;
      expect(inside, `${row.id}: ${model.toFixed(3)} against ${measured.toFixed(3)}`).toBe(true);
    }
  });

  it('keep every other row that was read inside the band, but for those named here', () => {
    // The laps of road tyre, semi-slick and slick are held by tests/tyre-spacing.test.ts.
    const out = TYRE_TESTS.filter((test) => test.status === 'measured' && checkTest(test)?.inside === false).map((test) => test.id);
    expect(out.sort()).toEqual([
      // The best tyre of each season four years after the first test of the kind, and a field of the ADAC two years after
      // another: the best of a test stands above the middle of its type.
      'tcs26s-dry-winter', 'tcs26s-wet7-allseason', 'adac26-dry-touring',
      // Ice whose temperature the ADAC does not give: the model answers for −5 °C, and at 0 °C it gives 0.075 to the test's 0.089.
      'adac25-ice-winter',
      // Snow of a hall and of a brand: 0.338 against the TCS's 0.292 to 0.306, and one brand's summer tyre, a third worse than the TCS's.
      'adac25-snow-allseason', 'brand-snow-allseason', 'brand-snow-touring',
      // The same brand's tyres on ice, further behind its Nordic one than those of the VTI's three series.
      'brand-ice-allseason', 'brand-ice-winter',
      // Two tests of nearly one size, 225/45 and 225/40 R18, floated at 90 to 97 and at 76 km/h: no law of width, tread and pressure holds both.
      'sa20-aquaplaning', 'golf-aquaplaning-225',
      // A stop on tyres rolled warm, below the window the maker gives them.
      'gt4-semi',
      // The makers' own tyre for one car, 1.01 g.
      'eray-allseason',
    ].sort());
  });

  it('cross on a wet road between 7 and 15 °C: the winter tyre ahead below, the summer one above', () => {
    const ahead = temperatures(0, 30, 0.1).filter((T) => onRoad('winter', 'wet', T) > onRoad('touring', 'wet', T));
    expect(ahead[0]).toBe(0);
    const crossing = ahead.at(-1)!;
    expect(ahead).toHaveLength(Math.round(crossing / 0.1) + 1);
    expect(crossing).toBeGreaterThan(7);
    expect(crossing).toBeLessThan(15);
  });

  it('leave the summer tyre ahead on a dry road, frost or heat', () => {
    for (const T of temperatures(-20, 40)) for (const summer of ['touring', 'street'] as const) expect(onRoad(summer, 'dry', T), `${summer} at ${T} °C`).toBeGreaterThan(onRoad('winter', 'dry', T));
    const winterOverSummer = (T: number): number => onRoad('winter', 'dry', T) / onRoad('touring', 'dry', T);
    // TCS: 25.9 against 31.0 m, 0.835.
    expect(winterOverSummer(33)).toBeGreaterThan(0.8);
    expect(winterOverSummer(33)).toBeLessThan(0.87);
    // 127–130 against 157–165 feet, 0.80: an excerpt nobody has checked, hence the wide bound.
    expect(winterOverSummer(-4)).toBeGreaterThan(0.75);
    expect(winterOverSummer(-4)).toBeLessThan(0.9);
  });
});

describe('snow and ice', () => {
  it('put the types in the order the tests found', () => {
    const on = (surface: SurfaceId) => (id: TyreId): number => onRoad(id, surface, surface === 'snow' ? -3 : -5);
    const snow = on('snow');
    expect(snow('slick')).toBeLessThan(snow('street'));
    expect(snow('street')).toBeLessThan(snow('allseason'));
    expect(snow('allseason')).toBeLessThanOrEqual(snow('winter'));
    expect(snow('winter')).toBeLessThanOrEqual(snow('studded'));
    const ice = (['touring', 'allseason', 'winter', 'nordic', 'studded'] as const).map(on('ice'));
    for (let k = 1; k < ice.length; k++) expect(ice[k]).toBeGreaterThan(ice[k - 1]!);
  });

  it('give studs their worth near melting ice and almost none on cold ice', () => {
    const studs = (T: number): number => onRoad('studded', 'ice', T) / onRoad('nordic', 'ice', T);
    expect(studs(0)).toBeGreaterThanOrEqual(1.4);
    expect(studs(-14)).toBeLessThanOrEqual(1.1);
    for (const T of temperatures(-20, -1)) expect(studs(T)).toBeGreaterThanOrEqual(studs(T - 1));
    // Colder ice than anyone measured, and ice that melts, stay at the ends of the measurements.
    expect(onRoad('nordic', 'ice', -30)).toBe(onRoad('nordic', 'ice', -14));
    expect(onRoad('nordic', 'ice', 3)).toBe(onRoad('nordic', 'ice', 0));
  });
});

describe('the share a wheel bus takes', () => {
  it('is exactly 1 on a dry road at the reference, so whoever asks no temperature keeps every result', () => {
    for (const id of IDS) {
      const { reference, mu } = TYRE_TYPES[id].dry;
      expect(surfaceShare(id, 'dry', reference), id).toBe(1);
      expect(surfaceGrip(id, 'dry', reference), id).toBe(TYRES[id].mu);
      expect(mu.value, id).toBe(TYRES[id].mu);
    }
    // A road tyre's reference is asphalt of 30 °C.
    expect(treadTemperature('dry', Celsius(30))).toBe(TYRE_TYPES.street.dry.reference);
  });

  it('is the friction over the type’s own dry one, and never leaves the floor’s range', () => {
    for (const id of IDS)
      for (const surface of SURFACE_IDS)
        for (const T of temperatures(-60, 200, 5)) {
          const share = surfaceShare(id, surface, Celsius(T));
          expect(share * TYRES[id].mu).toBeCloseTo(surfaceGrip(id, surface, Celsius(T)), 12);
          if (surface === 'ice') continue;
          const at = TYRE_TYPES[id][surface];
          expect(surfaceGrip(id, surface, Celsius(T))).toBeGreaterThanOrEqual(GRIP_FLOOR * at.mu.value - 1e-12);
          // The most a window can give over its reference is what the reference stands below the optimum.
          expect(surfaceGrip(id, surface, Celsius(T))).toBeLessThan(1.16 * at.mu.value);
        }
  });
});

describe('the table of types', () => {
  const figures = (record: object, path: string): Array<[string, Figure<unknown>]> =>
    Object.entries(record as Readonly<Record<string, unknown>>).flatMap(([key, v]): Array<[string, Figure<unknown>]> => {
      if (typeof v !== 'object' || v === null) return [];
      return 'status' in v ? [[`${path}.${key}`, v as Figure<unknown>]] : figures(v, `${path}.${key}`);
    });

  it('gives every type a band on every surface and every number a status', () => {
    for (const id of IDS) {
      const type = TYRE_TYPES[id];
      expect(type.id).toBe(id);
      for (const surface of SURFACE_IDS) {
        expect(type[surface].band.value, `${id} ${surface}`).toBeGreaterThan(0);
        expect(type[surface].band.value, `${id} ${surface}`).toBeLessThan(0.3);
      }
      const all = figures(type, id);
      // Friction, window and band on four surfaces, share and band on ice, dry share, tread, grooves, rolling.
      expect(all, id).toHaveLength(18);
      for (const [path, { status }] of all) expect(['measured', 'secondary', 'estimate'], path).toContain(status);
      // A bare number has no status: only the reference temperatures are such.
      const bare = [...SURFACE_IDS].flatMap((s) => Object.entries(type[s]).filter(([, v]) => typeof v === 'number').map(([key]) => key));
      expect(bare, id).toEqual(['reference', 'reference', 'reference', 'reference']);
    }
  });

  it('covers every id, in the lists that offer them and in the names', () => {
    expect([...IDS].sort()).toEqual(Object.keys(TYRES).sort());
    expect([...TYRE_IDS, 'rain'].sort()).toEqual([...IDS].sort());
    for (const id of TRACK_TYRE_IDS) expect(TYRE_IDS).toContain(id);
    // The designers list every type, each in one group.
    expect(Object.values(TYRE_GROUPS).flat().sort()).toEqual([...TYRE_IDS].sort());
    expect(TRACK_TYRE_IDS).toEqual(['street', 'semi', 'slick']);
    expect(new Set(IDS.map((id) => TYRE_NAMES[id])).size).toBe(IDS.length);
  });

  it('stands on four tyres of its own, and makes the others of the street tyre', () => {
    expect([TYRE_MU.classic, TYRE_MU.street, TYRE_MU.semi, TYRE_MU.slick]).toEqual([0.8, 1.14, 1.25, 1.35]);
    expect([BRUSH_SLIP_STIFFNESS.classic, BRUSH_SLIP_STIFFNESS.street, BRUSH_SLIP_STIFFNESS.semi, BRUSH_SLIP_STIFFNESS.slick]).toEqual([20, 22, 26, 30]);
    const street = TYRE_SETS.street;
    for (const [id, share] of Object.entries(STREET_SHARE) as Array<[TyreId, number]>) {
      expect(TYRE_MU[id] / TYRE_MU.street, id).toBeCloseTo(share, 12);
      expect(TYRE_SETS[id].PKX1 / street.PKX1, id).toBeCloseTo(share, 12);
      expect(TYRE_SETS[id].PKY1 / street.PKY1, id).toBeCloseTo(share, 12);
      // What a type does not claim stays the measured set's.
      expect({ ...TYRE_SETS[id], PKX1: 0, PKY1: 0, PHY1: 0, PHY2: 0 }).toEqual({ ...street, PKX1: 0, PKY1: 0, PHY1: 0, PHY2: 0 });
    }
  });
});

describe('the published tests', () => {
  it('are rows with an id of their own, a source, and a page to open for whatever a visitor sees', () => {
    expect(new Set(TYRE_TESTS.map((test) => test.id)).size).toBe(TYRE_TESTS.length);
    expect(new Set(TYRE_TESTS.map((test) => test.source))).toEqual(new Set(Object.keys(TYRE_SOURCES)));
    for (const test of TYRE_TESTS) if (test.status === 'measured') expect(TYRE_SOURCES[test.source].url, test.id).toMatch(/^https:/);
    for (const id of IDS) for (const surface of SURFACE_IDS) for (const test of shownTests(id, surface)) expect(test.status).toBe('measured');
  });

  it('are each held against the model or left to a stage by name', () => {
    for (const test of TYRE_TESTS) expect(checkTest(test, () => 100, () => 0.2) === null, test.id).toBe(laterStage(test) !== null);
  });
});

describe('src/tyres', () => {
  it('reaches no records, no Three.js and no text, so any thread may run it', () => {
    const files = filesUnder('src/tyres');
    // The laps against the clock and the whole car on its tyres load the wheels as the canonical lap does, so they stand
    // on the core of the suspension, which keeps to the same rule.
    const onTheChassis = /^src\/tyres\/(attack|shod|chain)\.ts$/;
    for (const file of ['attack', 'car-heat', 'chain', 'friction', 'grip', 'heat-account', 'lap-heat', 'rubber', 'shod', 'size', 'slip-power', 'thermal', 'types', 'water', 'wear']) expect(files).toContain(`src/tyres/${file}.ts`);
    for (const file of files) {
      const all = [file, ...reachable(file).keys()];
      const cores = onTheChassis.test(file) ? /^src\/(tyres|vehicle|shared|suspension)\// : /^src\/(tyres|vehicle|shared)\//;
      expect(all.filter((f) => !cores.test(f)), file).toEqual([]);
      expect(all.flatMap(referencesOf).filter((ref) => ref.kind !== 'type').map((ref) => ref.to).filter((to) => !to.startsWith('src/')), file).toEqual([]);
    }
  });
});

describe('what the pages say of a figure', () => {
  // The type's article prints the status beside each figure; where the figure is from, the register says (sources/facts/tyre-types).
  it('is «estimate» exactly where the register has no document for it', () => {
    const docs = new Map(documents().map((doc) => [doc.id, doc]));
    const said: string[] = [];
    let seen = 0;
    for (const id of IDS) {
      const origins = new Map([...originsOf(`tyre-types/${id}`, docs)].map(([figure, origin]) => [figure.path, origin.state]));
      const type: Record<string, unknown> = { ...TYRE_TYPES[id] };
      for (const [group, value] of Object.entries(type)) {
        const figures = value && typeof value === 'object' ? ('status' in value ? [[group, value]] : Object.entries(value).map(([key, figure]) => [`${group}.${key}`, figure])) : [];
        for (const [path, figure] of figures as Array<[string, Partial<Figure<unknown>>]>) {
          const state = origins.get(path);
          // The dry friction is TYRE_MU over again, and its own row says what that one stands on.
          if (!figure?.status || state === undefined || path === 'dry.mu') continue;
          seen++;
          if ((figure.status === 'estimate') !== (state === 'estimate')) said.push(`${id}.${path}: ${figure.status}, ${state}`);
        }
      }
    }
    expect(seen).toBeGreaterThan(90);
    expect(said).toEqual([]);
  });
});
