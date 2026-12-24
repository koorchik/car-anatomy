// The same car on the same tyre at the same temperature has one figure on every page of the tyres' section, and its lap
// without heat is the lap of the oil page: each page asks its own reading, so here they are held to each other.

import { describe, expect, it } from 'vitest';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { OPEN_TYRE_PAGES } from '../src/data/tyres.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { lapFor } from '../src/lubrication/scenario.ts';
import { BarDifference, Celsius, Degrees, Millimetres, type MetresPerS } from '../src/shared/units.ts';
import { PUDDLE } from '../src/tyres/chain.ts';
import { axleFriction, floatsAt, patchOf } from '../src/tyres/shod.ts';
import { canonicalTime } from '../src/ui/tyres/attack-job.ts';
import { ATTACK_CARS, coldBar, DEFAULT_ATTACK, settingsOf } from '../src/ui/tyres/attack-state.ts';
import { carOn, roadOf } from '../src/ui/tyres/lanes.ts';
import { readPatch, standingLoad } from '../src/ui/tyres/patch-reading.ts';
import { patchStateOf } from '../src/ui/tyres/patch-state.ts';
import { readRubber, rubberStateOf } from '../src/ui/tyres/rubber-reading.ts';
import { COMPARE_CARS, DEFAULT_STATE, type CompareState } from '../src/ui/tyres/state.ts';
import type { CarId } from '../src/data/ids.ts';
import { readWater, waterStateOf } from '../src/ui/tyres/water-reading.ts';
import { TRACK_TYRE_IDS } from '../src/vehicle/vehicle.ts';

const STANDING = 0 as MetresPerS;

describe.each(OPEN_TYRE_PAGES)('%s on every page of the section', (type) => {
  it('has the comparison’s friction and print under a wheel of the standing car', () => {
    for (const { id: car } of COMPARE_CARS) {
      for (const [temperature, tread] of [[-10, null], [5, null], [20, null], [35, null], [20, Millimetres(3)]].map(([t, mm]) => [Celsius(t!), mm as Millimetres | null] as const)) {
        const compared: CompareState = { ...DEFAULT_STATE, car, types: [type], surface: 'dry', temperature, tread };
        const shod = carOn(compared, type);
        const said = `${car} ${temperature} °C ${tread ?? 'new'}`;
        // The block of rubber is always a new tyre's.
        if (tread === null) expect(readRubber({ ...rubberStateOf(type, {}), car, temperature }).friction, said).toBeCloseTo(axleFriction(shod, roadOf(compared), 0, STANDING), 12);
        for (const axle of [0, 1] as const) {
          const wheel: CompareState = { ...patchStateOf(type, {}), car, temperature, tread, axle };
          const patch = readPatch(wheel, standingLoad(wheel));
          // The search for the peak goes by steps of 0.05°.
          expect(patch.friction, said).toBeCloseTo(axleFriction(shod, roadOf(compared), axle, STANDING), 4);
          const print = patchOf(shod, roadOf(compared), axle, STANDING);
          expect([patch.print.length, patch.print.width], said).toEqual([print.length, print.width]);
        }
      }
    }
  });

  it('answers a slip to one side as to the other, and a wheel that rolls freely pushes the car nowhere', () => {
    const wheel = (slip: number, along: number) => readPatch({ ...patchStateOf(type, {}), slip: Degrees(slip), along });
    for (const along of [-10, 0, 5]) for (const slip of [0, 2, 8]) {
      const [one, other] = [wheel(slip, along), wheel(-slip, along)];
      const said = `${slip}°, ${along} %`;
      expect(one.across + other.across, said).toBeCloseTo(0, 6);
      expect(one.moment + other.moment, said).toBeCloseTo(0, 6);
      expect(one.along - other.along, said).toBeCloseTo(0, 6);
      if (along === 0) expect(one.along, said).toBeCloseTo(0, 6);
    }
  });

  it('floats up at the comparison’s speed, the first axle first', () => {
    for (const { id: car } of COMPARE_CARS) {
      const { floats, rearFloats } = readWater({ ...waterStateOf(type, {}), car });
      expect([floats, rearFloats], car).toEqual([...floatsAt(carOn({ ...DEFAULT_STATE, car, types: [type] }, type), PUDDLE)]);
    }
  });
});

it('laps without heat in the oil page’s time, to the bit', () => {
  const both = ATTACK_CARS.flatMap(({ id }) => SUMP_CARS.filter(({ vehicle }) => vehicle.carId === id));
  expect(both.length).toBeGreaterThan(5);
  for (const { engineId, vehicle } of both) {
    for (const tyre of TRACK_TYRE_IDS) {
      const { wideFront: _front, wideRear: _rear, ...set } = settingsOf(DEFAULT_ATTACK);
      const bar = coldBar(tyre, BarDifference(0));
      const time = canonicalTime({ ...set, car: vehicle.carId as CarId, tyre, wideFront: Millimetres(0), wideRear: Millimetres(0), front: bar, rear: bar });
      expect(time, `${engineId} ${tyre}`).toBe(lapFor(designFromSpec(engineById(engineId)!), engineFacts(engineId) ?? null, vehicle, tyre).lapTime);
    }
  }
}, 60_000);
