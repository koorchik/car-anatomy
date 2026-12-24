// One type of tyre on one road at one temperature is one friction in every section: the type's table (src/tyres/types.ts)
// is asked by the comparison of tyres, the stops and the scenes of the brakes, the drivetrains, the gearboxes' drive, the
// car builder and the drive of a car, each through a function of its own, and here they answer side by side. The pages of
// the tyres' section are held to each other in tests/tyres-agree.test.ts, the sections' figures of a car as it was made in
// tests/vehicle-consistency.test.ts.

import { describe, expect, it } from 'vitest';
import { roadShare, tyreGrip } from '../src/brakes/grip.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { onTyres } from '../src/car-designer/drive-tyres.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { stabilityPartsOf } from '../src/data/brake-stability.ts';
import { stopPartsOf, stopRunOf } from '../src/data/brake-stops.ts';
import { underWheels } from '../src/data/brake-traction.ts';
import { TYRE_NAMES } from '../src/data/tyre-names.ts';
import { roadShareOf } from '../src/drive-layout/launch-car.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { Celsius, KmPerH, kmhToMps, type MetresPerS } from '../src/shared/units.ts';
import { gripChassisFor, onSurface, steadyLimits } from '../src/suspension/lap.ts';
import { surfaceGrip } from '../src/tyres/grip.ts';
import { axleFriction, turnLimit } from '../src/tyres/shod.ts';
import { icyRoadShare, SHOD_ROAD, SHOD_TYPES, shodShare } from '../src/tyres/shoes.ts';
import { REFERENCE, TYRE_TYPES } from '../src/tyres/types.ts';
import { comparisonFromQuery, lanesOf } from '../src/ui/brakes/stop/comparison.ts';
import { fourOrWinter } from '../src/ui/drivetrains/four-or-winter.ts';
import { roadMu } from '../src/ui/gearboxes/drive-panel.ts';
import { carOn, roadOf } from '../src/ui/tyres/lanes.ts';
import { stopHref, stopOfTypesHref } from '../src/ui/tyres/pages.ts';
import { COMPARE_CARS, DEFAULT_STATE, type CompareState } from '../src/ui/tyres/state.ts';
import { shoeSelectHtml, stopHref as stopOfShoe, tyresHref } from '../src/ui/widgets/shoe.ts';
import { G } from '../src/vehicle/constants.ts';
import { ROAD_SURFACE_IDS, SURFACE_IDS, SURFACE_MU, type RoadSurfaceId } from '../src/vehicle/surface.ts';
import { BRAKING_OVER_CORNERING, TYRE_MU } from '../src/vehicle/tyre-data.ts';
import { TYRE_IDS, TYRES } from '../src/vehicle/vehicle.ts';

const CAR = 'porsche-718-cayman-gt4';
const STANDING = 0 as MetresPerS;
const car = carBodyById(CAR)!;
const HARD = ROAD_SURFACE_IDS.filter((s) => s !== 'dry');

/** The road of the comparison on which a type has the figure of its table: that of the scenes which ask for no temperature. */
const compared = (type: (typeof TYRE_IDS)[number], surface: RoadSurfaceId): CompareState =>
  ({ ...DEFAULT_STATE, car: CAR, types: [type], surface, temperature: surface === 'dry' ? SHOD_ROAD.dry : REFERENCE[surface] });

describe.each(TYRE_IDS)('%s, one friction in every section', (type) => {
  const table = (surface: (typeof SURFACE_IDS)[number]): number => (surface === 'dry' ? TYRE_MU[type] : surfaceGrip(type, surface, REFERENCE[surface]));

  it('the tyres, the stops, the scenes of the brakes and the drive of a car', () => {
    const own = driveOf(onTyres(factoryBuild(CAR), { id: type })).perf.car.tyre.id;
    expect(own).toBe(type);
    for (const surface of HARD) {
      const mu = table(surface);
      // A road of the tests is as wet as its film: no water stands, so the speed and the tread take nothing.
      const state = compared(type, surface);
      expect(axleFriction(carOn(state, type), roadOf(state), 0, STANDING), `${surface}: the comparison`).toBeCloseTo(mu, 12);
      expect(roadShare(type, surface) * TYRE_MU[type], `${surface}: the brakes`).toBeCloseTo(mu, 12);
      expect(tyreGrip(car, type, surface).mu, `${surface}: the balance of the brakes`).toBeCloseTo(mu * BRAKING_OVER_CORNERING[type], 12);
      // The drive of a car (drive-mode.ts) puts this share under its wheels, and its own tyres are of the type.
      expect(roadShare(own, surface) * TYRE_MU[own], `${surface}: the drive`).toBeCloseTo(mu, 12);
      const { surfaceMu } = stopPartsOf({ car: CAR, tyre: type, surface, fromKmh: KmPerH(50) }).common;
      for (const share of Array.from(surfaceMu!)) expect(share * TYRE_MU[type], `${surface}: the stop`).toBeCloseTo(mu, 12);
      const esp = stabilityPartsOf({ car: CAR, tyre: type, surface, esp: true }).surfaceMu;
      for (const share of esp!) expect(share * TYRE_MU[type], `${surface}: the manoeuvres of ESP`).toBeCloseTo(mu, 12);
      // The traction control's runs are on the car's own tyres: a share of theirs stands for any type.
      expect(underWheels(CAR, surface, type)[0] * TYRE_MU[car.tyre.id], `${surface}: the gas of the traction control`).toBeCloseTo(mu, 12);
    }
  });

  it('holds in the bend of the comparison what the lap’s car holds on the same road', () => {
    for (const surface of ROAD_SURFACE_IDS) {
      const state = compared(type, surface);
      const grip = gripChassisFor(car, TYRES[type]);
      const share = surface === 'dry' ? 1 : table(surface) / TYRE_MU[type];
      const limit = steadyLimits(onSurface(grip, share)).skidpad;
      // On a dry road the comparison is asked at 30 °C, which is the temperature of the dry test for road tyres alone.
      const warm = surface === 'dry' && TYRE_TYPES[type].dry.reference !== 50;
      if (!warm) expect(turnLimit(carOn(state, type), roadOf(state), STANDING) / limit, surface).toBeCloseTo(1, 9);
    }
  });
});

describe('the drivetrains and the gearboxes', () => {
  it('put the same friction under a car as the brakes, whatever tyre it was made with', () => {
    for (const { id } of COMPARE_CARS) {
      const record = carBodyById(id)!;
      for (const tyre of SHOD_TYPES) {
        for (const surface of HARD) {
          const mu = surfaceGrip(tyre, surface, REFERENCE[surface]);
          const mounted = TYRE_MU[record.tyre.id];
          expect(roadShareOf(record, { surface, tyre }) * mounted, `${id} ${tyre} ${surface}`).toBeCloseTo(mu, 12);
          expect(roadMu({ surface, tyre }, record.tyre.id) * mounted).toBeCloseTo(mu, 12);
          expect(roadShare(tyre, surface) * TYRE_MU[tyre]).toBeCloseTo(mu, 12);
        }
        expect(icyRoadShare(tyre, record.tyre.id)('ice') * TYRE_MU[record.tyre.id]).toBeCloseTo(surfaceGrip(tyre, 'ice', SHOD_ROAD.ice), 12);
      }
    }
  });

  it('say of four driven wheels against winter tyres the bend that the comparison has', () => {
    for (const surface of ['snow', 'ice'] as const) {
      const said = fourOrWinter(CAR, surface);
      for (const { tyre, bendG } of [said.four, said.two]) {
        const state = compared(tyre, surface);
        expect((bendG * G) / turnLimit(carOn(state, tyre), roadOf(state), STANDING), `${tyre} ${surface}`).toBeCloseTo(1, 9);
      }
    }
  });
});

describe('with no tyre chosen', () => {
  it('the older pages keep the shares they had before the types came', () => {
    const { gravel: _gravel, ...before } = SURFACE_MU;
    expect(before).toEqual({ dry: 1, wet: 0.7, snow: 0.3, ice: 0.1 });
    for (const surface of SURFACE_IDS) for (const mounted of TYRE_IDS) expect(shodShare('weather', surface, mounted)).toBe(SURFACE_MU[surface]);
  });

  it('a car stops and drives on the type it was made with', () => {
    expect(stopPartsOf({ car: CAR, fromKmh: KmPerH(50) }).common).toMatchObject({ surfaceMu: [1, 1, 1, 1] });
    expect(driveOf(factoryBuild(CAR)).perf.car.tyre.id).toBe(car.tyre.id);
  });
});

describe('a whole stop', () => {
  const held = (tyre: (typeof TYRE_IDS)[number], surface: (typeof SURFACE_IDS)[number], electronics = true): number => {
    const { end, brakingM } = stopRunOf({ car: CAR, tyre, surface, fromKmh: KmPerH(50), electronics }).finish().result;
    expect(end).toBe('stopped');
    return kmhToMps(KmPerH(50)) ** 2 / (2 * G * brakingM);
  };

  it('on snow is as long as the type’s friction says, with what the brakes need to build up', () => {
    for (const tyre of ['touring', 'winter', 'studded'] as const) {
      const mu = surfaceGrip(tyre, 'snow', REFERENCE.snow);
      expect(held(tyre, 'snow') / mu, tyre).toBeGreaterThan(0.85);
      expect(held(tyre, 'snow') / mu, tyre).toBeLessThan(1.05);
    }
  });

  it('on gravel is one for a summer and a winter tyre, and shorter without the anti-lock', () => {
    const [summer, winter] = [held('street', 'gravel'), held('winter', 'gravel')];
    expect(Math.abs(summer / winter - 1)).toBeLessThan(0.05);
    expect(Math.abs(summer - TYRE_TYPES.street.gravel.mu.value)).toBeLessThan(0.05);
    expect(held('street', 'gravel', false)).toBeGreaterThan(1.1 * summer);
    expect(held('winter', 'gravel', false)).toBeGreaterThan(1.1 * winter);
  });
});

describe('the names and the ways between the pages', () => {
  it('call a type by one name, in the drivetrains’ list too', () => {
    const options = shoeSelectHtml('x');
    for (const type of SHOD_TYPES) expect(options).toContain(`<option value="${type}">${TYRE_NAMES[type]}</option>`);
    for (const type of TYRE_IDS) expect(TYRE_NAMES[type], type).toBeTruthy();
  });

  it('lead to the stopping distance with the type, the road and the car, and it opens on them', () => {
    const state: CompareState = { ...DEFAULT_STATE, car: CAR, types: ['winter', 'touring'], surface: 'snow' };
    for (const href of [stopHref(state)!, stopOfShoe('winter', 'snow', CAR)!]) {
      expect(lanesOf(comparisonFromQuery(parseRoute(href).query))[0], href).toMatchObject({ car: CAR, tyre: 'winter', surface: 'snow' });
    }
    const each = lanesOf(comparisonFromQuery(parseRoute(stopOfTypesHref(state)!).query)).slice(0, 2);
    expect(each.map((lane) => lane.tyre)).toEqual(['winter', 'touring']);
    expect(tyresHref('winter', 'snow', CAR)).toBe(`#/tyres?t=winter&g=snow&c=${CAR}`);
  });

  it('and one temperature is one road: a colder one moves every section that takes it alike', () => {
    for (const type of SHOD_TYPES) {
      for (const T of [-15, -5, 0]) {
        const state = { ...compared(type, 'ice'), temperature: Celsius(T) };
        const comparison = axleFriction(carOn(state, type), roadOf(state), 0, STANDING);
        expect(shodShare(type, 'ice', 'street', Celsius(T)) * TYRE_MU.street, `${type} ${T} °C`).toBeCloseTo(comparison, 12);
      }
    }
  });
});
