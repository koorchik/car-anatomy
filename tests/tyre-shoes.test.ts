// The tyres a visitor puts on a car of the drivetrain and gearbox scenes (stage T5b). Shod for the weather nothing
// moves, to the bit; a type takes its place on snow and ice in the order the tests of real tyres give; every choice
// moves a figure of every scene that offers it; and the words about four driven wheels on summer tyres against two on
// winter ones say what the launch model and steadyLimits give.

import { describe, expect, it } from 'vitest';
import { carBodyById } from '../src/data/car-bodies.ts';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf, layoutPage, LAYOUT_PAGES } from '../src/data/drive-layouts.ts';
import { buildTwoAxleDrive, drivelineRecords } from '../src/data/driveline-drive.ts';
import { roadShareOf } from '../src/drive-layout/launch-car.ts';
import { CORNER_STOCK } from '../src/drive-layout/corner.ts';
import { editDriveline } from '../src/drive-layout/edit-driveline.ts';
import { stockOf } from '../src/drive-layout/flow-rig.ts';
import { IceRun, iceFacts, iceSteps, iceUnder, LATE_THRESHOLD } from '../src/drive-layout/ice-rig.ts';
import { AwdRig } from '../src/drivetrain/awd-rig.ts';
import { HILL_HOLD_S } from '../src/drivetrain/diff-rig.ts';
import { G, Metres, Seconds } from '../src/shared/units.ts';
import { gripChassisFor, onSurface, steadyLimits } from '../src/suspension/lap.ts';
import { neighbourHref, neighbours } from '../src/shell/catalogue.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { icyRoadShare, SHOD_ROAD, SHOD_TYPES, shodShare, SHOES, shoeOf } from '../src/tyres/shoes.ts';
import { surfaceGrip, surfaceShare, treadTemperature } from '../src/tyres/grip.ts';
import { REFERENCE } from '../src/tyres/types.ts';
import { DRIVETRAIN_CATALOGUE } from '../src/ui/drivetrains/catalogue.ts';
import { fourOrWinter } from '../src/ui/drivetrains/four-or-winter.ts';
import { fourOrWinterText } from '../src/ui/drivetrains/four-or-winter-text.ts';
import { k2RaceRequests } from '../src/ui/drivetrains/k2-race.ts';
import { cornerRace } from '../src/ui/drivetrains/layout/corner-race.ts';
import { applyAwdScene, stepsOf } from '../src/ui/drivetrains/layout/awd-steps.ts';
import { COMPARE_CARS, raceOf } from '../src/ui/drivetrains/race.ts';
import { num } from '../src/ui/drivetrains/words.ts';
import { DEFAULT_DRIVE_SETTINGS, roadMu } from '../src/ui/gearboxes/drive-panel.ts';
import { shoeNote } from '../src/ui/widgets/shoe.ts';
import { ROAD_SURFACE_IDS, SURFACE_IDS, SURFACE_MU, type RoadSurfaceId } from '../src/vehicle/surface.ts';
import { TYRE_MU } from '../src/vehicle/tyre-data.ts';
import { TYRES, type TyreId } from '../src/vehicle/vehicle.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const CIVIC = 'civic-type-r-fk8';
const SNOW_ORDER = ['touring', 'offroad', 'allseason', 'winter', 'nordic', 'studded'] as const;
const ICE_ORDER = ['offroad', 'touring', 'allseason', 'winter', 'nordic', 'studded'] as const;
const rises = (values: readonly number[]): void => values.slice(1).forEach((v, i) => expect(v, values.join()).toBeGreaterThan(values[i]!));
const MOUNTED = Object.keys(TYRE_MU) as TyreId[];

describe('shod for the weather', () => {
  it('is SURFACE_MU to the bit, whatever the car stands on', () => {
    for (const surface of SURFACE_IDS) for (const mounted of MOUNTED) expect(shodShare('weather', surface, mounted)).toBe(SURFACE_MU[surface]);
    for (const surface of SURFACE_IDS) expect(icyRoadShare('weather', 'street')(surface)).toBe(SURFACE_MU[surface]);
  });

  it('is what every control and every address without the key gives', () => {
    expect(shoeOf(undefined)).toBe('weather');
    expect(shoeOf('slick')).toBe('weather');
    expect(DEFAULT_DRIVE_SETTINGS.tyre).toBe('weather');
    expect(raceOf(CIVIC, { surface: 'snow', tyre: 'weather' }).setup).toEqual(raceOf(CIVIC, { surface: 'snow' }).setup);
    const run = iceOf('fwd');
    expect(editDriveline(run.stock, { tyre: 'winter' }, run.stock).tyre).toBe('winter');
    expect(editDriveline({ ...run.stock, tyre: 'winter' }, { tyre: 'weather' }, run.stock)).toEqual(run.stock);
    expect(editDriveline(run.stock, { tyre: 'made up' as never }, run.stock)).toEqual(run.stock);
  });
});

describe('a type of tyre', () => {
  it('holds its own friction on any car: the share is of the dry friction of the tyre the car is modelled on', () => {
    for (const surface of SURFACE_IDS)
      for (const type of SHOD_TYPES)
        for (const mounted of MOUNTED)
          expect(shodShare(type, surface, mounted) * TYRE_MU[mounted]).toBeCloseTo(surfaceGrip(type, surface, treadTemperature(surface, SHOD_ROAD[surface])), 12);
  });

  it.each<[RoadSurfaceId, readonly (typeof SHOD_TYPES)[number][]]>([
    ['snow', SNOW_ORDER],
    ['ice', ICE_ORDER],
  ])('takes its place on %s in a launch, on every car and every drive', (surface, order) => {
    for (const car of COMPARE_CARS) {
      const races = order.map((tyre) => raceOf(car, { surface, tyre }));
      races[0]!.lanes.forEach((_, k) => rises(races.map((r) => r.lanes[k]!.limitG)));
    }
  });

  it('moves a figure of the comparison on every road, and the full model races on the same friction', () => {
    for (const surface of ROAD_SURFACE_IDS)
      for (const tyre of SHOD_TYPES) {
        const race = raceOf(CIVIC, { surface, tyre });
        expect(race.lanes[0]!.limitG, `${surface} ${tyre}`).not.toBe(raceOf(CIVIC, { surface }).lanes[0]!.limitG);
        const share = roadShareOf(race.record, race.setup);
        for (const request of k2RaceRequests(race)) expect(request.surfaceMu).toEqual([share, share, share, share]);
      }
  });

  it('says measured only of a figure a test gave: an account of one, and all between the tests, is an estimate', () => {
    expect(shoeNote('winter', 'snow')).toMatch(/0,34 .*\(виміряно\)/);
    expect(shoeNote('touring', 'snow')).toMatch(/0,16 .*\(виміряно\)/);
    // Ice was measured at 0 and at −14 °C, and the scenes stand between.
    for (const type of SHOD_TYPES) expect(shoeNote(type, 'ice'), type).toContain('(оцінка)');
    expect(shoeNote('winter', 'dry', SHOD_ROAD.ice)).toContain('(оцінка)');
  });

  it('goes with the visitor to the next layout, as the scene does', () => {
    const { next } = neighbours(DRIVETRAIN_CATALOGUE, parseRoute('#/drivetrains/fwd?s=ice&t=winter'))!;
    expect(parseRoute(neighbourHref(DRIVETRAIN_CATALOGUE, parseRoute('#/drivetrains/fwd?s=ice&t=winter'), next)).query).toMatchObject({ s: 'ice', t: 'winter' });
  });

  it('moves the road of the car in the gearbox section', () => {
    for (const surface of ROAD_SURFACE_IDS) {
      const of = SHOES.map((tyre) => roadMu({ surface, tyre }, 'street'));
      expect(of[0]).toBe(SURFACE_MU[surface]);
      for (const mu of of.slice(1)) expect(mu, surface).not.toBe(of[0]);
    }
  });
});

function iceOf(id: 'fwd' | 'mr'): IceRun {
  const { car } = layoutPage(id)!;
  return new IceRun(drivelineRecords(car), { cgHeightM: Metres(cgHeightOf(carById(car)!).m) });
}

describe('one wheel on ice', () => {
  const run = iceOf('mr');
  const limits = (tyre: (typeof SHOES)[number]) => {
    run.apply(editDriveline(run.stock, { tyre }, run.stock));
    return iceFacts(run);
  };

  it('is held by a type in its order, and each has its own hill between the two limits', () => {
    rises(ICE_ORDER.map((tyre) => limits(tyre).limit));
    for (const tyre of SHOD_TYPES) {
      const facts = limits(tyre);
      expect(facts.limit).not.toBe(limits('weather').limit);
      expect(facts.grade, tyre).toBeGreaterThan(facts.limit + 0.04);
      expect(facts.grade, tyre).toBeLessThan(facts.edlLimit - 0.03);
    }
  });

  it('climbs that hill with the brake and slides back without it, on the softest and the hardest on ice', { timeout: 60_000 }, () => {
    for (const tyre of ['offroad', 'winter', 'studded'] as const) {
      const facts = limits(tyre);
      run.apply(editDriveline(run.stock, { tyre, grounds: iceUnder(run.slots[0]), input: 1, grade: facts.grade }, run.stock));
      run.restart();
      run.go(true);
      run.advance(Seconds(HILL_HOLD_S + 2));
      const r = run.readings();
      expect(r.v, tyre).toBeGreaterThan(0.3);
      expect(r.plainV, tyre).toBeLessThan(-0.05);
    }
  });
});

describe('one wheel on ice of the front-driven car on studs, whose two limits stand close', () => {
  it('still shows what the captions say: the brake carries the car up well under its limit, and a higher threshold holds it slower', { timeout: 60_000 }, () => {
    const run = iceOf('fwd');
    run.apply(editDriveline(run.stock, { tyre: 'studded' }, run.stock));
    const facts = iceFacts(run);
    expect(facts.edlLimit - facts.limit).toBeLessThan(0.1);
    const [, climb, late] = iceSteps(facts, run.slots[0]);
    const after10s = [climb!, late!].map(({ change }) => {
      run.apply(editDriveline(run.stock, { tyre: 'studded', ...change }, run.stock));
      run.restart();
      run.go(true);
      run.advance(Seconds(10));
      return { ...run.readings() };
    });
    const [low, high] = after10s;
    expect(low!.plainV).toBeLessThan(-0.05);
    expect(high!.v).toBeCloseTo(facts.settles(LATE_THRESHOLD), 0);
    expect(low!.v).toBeGreaterThan(1.3 * high!.v);
  });
});

describe('the steps on ice of a car with both axles driven', () => {
  const build = (id: BodyCarId) => buildTwoAxleDrive(id);
  const pages = LAYOUT_PAGES.filter((p) => stepsOf(p.id, 'ice', build).length > 0).map((p) => p.id);

  it('put each type on the hill worked out for it, and leave the low range on the car’s own tyres', () => {
    expect(pages).toEqual(expect.arrayContaining(['centre-lsd', 'full-time', 'hang-on']));
    for (const page of pages) {
      const hill = (tyre: (typeof SHOES)[number]): number => Math.max(...stepsOf(page, 'ice', build, tyre).map((s) => s.scene.grade));
      rises(ICE_ORDER.map(hill));
      for (const tyre of SHOD_TYPES) expect(hill(tyre)).not.toBe(hill('weather'));
    }
    expect(stepsOf('full-time', 'low', build, 'studded').map((s) => s.text)).toEqual(stepsOf('full-time', 'low', build).map((s) => s.text));
  });

  it('are true on the hardest tyre too: the open centre stands on its hill and the locked one climbs it', { timeout: 60_000 }, () => {
    for (const tyre of ['offroad', 'studded'] as const) {
      const [level, hill] = stepsOf('centre-lsd', 'ice', build, tyre);
      const rig = new AwdRig({ build: (o) => buildTwoAxleDrive(hill!.scene.car, o) });
      applyAwdScene(rig, hill!.scene, tyre);
      rig.advance(Seconds(8));
      expect(rig.readings().v, tyre).toBeLessThan(0.02);
      rig.setMode('locked');
      rig.restart();
      rig.go(true);
      rig.advance(Seconds(5));
      expect(rig.readings().v, tyre).toBeGreaterThan(1);
      // Step 1 gives its figures before the car is up with the engine.
      applyAwdScene(rig, level!.scene, tyre);
      let said = '';
      for (let i = 0; i < 150; i++) {
        rig.advance(Seconds(1 / 30));
        said = level!.result({ rig: rig.readings(), car: hill!.scene.car }, {} as never) || said;
      }
      expect(said, tyre).toMatch(/м\/с²/);
    }
  });
});

describe('the gas in a turn', () => {
  it('runs every car of the picture on the dry friction of the type', () => {
    const records = drivelineRecords(CIVIC);
    const stock = stockOf(records, Metres(cgHeightOf(records.car).m));
    const race = (tyre: (typeof SHOES)[number]) => cornerRace(records, editDriveline(stock, { tyre }, stock), stock, CORNER_STOCK, 'drives');
    for (const { request } of race('weather').lanes) expect(request.surfaceMu).toEqual([1, 1, 1, 1]);
    for (const tyre of SHOD_TYPES) {
      const { share, lanes } = race(tyre);
      expect(share).toBeLessThan(1);
      for (const { request } of lanes) expect(request.surfaceMu).toEqual([share, share, share, share]);
    }
  });
});

describe('four driven wheels on summer tyres against two on winter ones', () => {
  it('takes the pull from the launch model and the bend from steadyLimits', () => {
    for (const car of COMPARE_CARS)
      for (const surface of ['snow', 'ice'] as const) {
        const { four, two } = fourOrWinter(car, surface);
        expect(four.lane).toBe('ideal');
        expect(['fwd', 'rwd']).toContain(two.lane);
        for (const it of [four, two]) {
          expect(it.pullG).toBe(raceOf(car, { surface, tyre: it.tyre }).lanes.find((l) => l.lane === it.lane)!.limitG);
          const record = carBodyById(car)!;
          // On tyres of the type itself, as the comparison of tyres has them (tests/tyre-consistency.test.ts).
          const held = steadyLimits(onSurface(gripChassisFor(record, TYRES[it.tyre]), surfaceShare(it.tyre, surface, REFERENCE[surface])));
          expect([it.bendG, it.brakeG]).toEqual([held.skidpad / G, held.braking / G]);
        }
      }
  });

  it('on snow two on winter tyres win both on every car raced; on ice four still pull away better, and hold less in the bend', () => {
    for (const car of COMPARE_CARS) {
      const snow = fourOrWinter(car, 'snow');
      expect(snow.two.pullG, car).toBeGreaterThan(snow.four.pullG);
      expect(snow.two.bendG, car).toBeGreaterThan(1.8 * snow.four.bendG);
      const ice = fourOrWinter(car, 'ice');
      expect(ice.two.pullG, car).toBeLessThan(ice.four.pullG);
      // On ice a winter tyre holds but a seventh more than a summer one, and less of it on a tall car.
      expect(ice.two.bendG, car).toBeGreaterThan(1.05 * ice.four.bendG);
    }
  });

  it('says what its numbers say, whichever way they fall', () => {
    const snow = fourOrWinter(CIVIC, 'snow');
    const text = fourOrWinterText(snow, CIVIC);
    expect(text).toContain('два ведучі колеса на зимових шинах рушають краще за чотири');
    for (const v of [num(snow.two.pullG, 2), num(snow.four.pullG, 2), num(snow.two.bendG / snow.four.bendG, 1)]) expect(text).toContain(v);
    expect(fourOrWinterText(fourOrWinter(CIVIC, 'ice'), CIVIC)).toContain('чотири ведучі колеса на літніх шинах ще рушають краще');
  });
});
