// How far the types of tyre stand from each other (stage T6 of the tyres plan): the steps between their dry friction are
// solved from laps of one car on two types, so the laps of the site must stand as far apart as those did.

import { describe, expect, it } from 'vitest';
import { brakeChassis } from '../src/data/brake-stops.ts';
import { CARS } from '../src/data/cars.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { lapTyreOf } from '../src/data/lap-tyre.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { checkTest } from '../src/data/tyre-check.ts';
import { TYRE_TESTS } from '../src/data/tyre-tests.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { lapFor } from '../src/lubrication/scenario.ts';
import { KmPerH, kmhToMps } from '../src/shared/units.ts';
import { brakingDistance } from '../src/suspension/brake-turn.ts';
import { carLapChassis } from '../src/ui/car/lap-job.ts';
import { replayLap } from '../src/suspension/lap-replay.ts';
import { TYRE_MU } from '../src/vehicle/tyre-data.ts';
import { TYRES, type TyreId } from '../src/vehicle/vehicle.ts';

const GT4 = 'porsche-718-cayman-gt4';
const lapOn = (carId: string, type: TyreId) => {
  const car = SUMP_CARS.find((c) => c.car === carId)!;
  return lapFor(designFromSpec(engineById(car.engineId)!), engineFacts(car.engineId) ?? null, car.vehicle, type);
};
const stopFrom100 = (type?: TyreId): number => brakingDistance(brakeChassis(GT4, type), kmhToMps(KmPerH(100)))!;

describe('the steps between the types', () => {
  // Rows that were read; the fourth, 0.6 % between a semi-slick and a slick on an M2 CS, is an excerpt nobody has checked.
  const steps = TYRE_TESTS.filter((test) => test.figure.kind === 'lapGain' && test.status === 'measured');

  it('part the laps of three cars as far as the tests did, within 1.5 points', () => {
    expect(steps.map((test) => test.id)).toEqual(['i30n-street-semi', 'i30n-semi-slick', 'm240i-street-track200']);
    for (const carId of ['civic-type-r-fk8', GT4, 'porsche-911-gt3-991-2'])
      for (const step of steps) {
        const { measured, model, inside } = checkTest(step, (type) => lapOn(carId, type).lapTime)!;
        expect(Math.abs(model - measured), `${carId}, ${step.id}: ${model.toFixed(1)} % against ${measured.toFixed(1)} %`).toBeLessThan(1.5);
        expect(inside, `${carId}, ${step.id}`).toBe(true);
      }
  });

  it('leave every road type below the sport summer tyre, and each track type above the one before', () => {
    for (const id of ['touring', 'allseason', 'winter', 'nordic', 'studded', 'offroad', 'rain', 'classic'] as const) expect(TYRE_MU[id], id).toBeLessThan(TYRE_MU.street);
    const track = (['street', 'track200', 'semi', 'slick'] as const).map((id) => TYRE_MU[id]);
    for (let k = 1; k < track.length; k++) expect(track[k]).toBeGreaterThan(track[k - 1]!);
  });
});

describe('the 718 Cayman GT4 on semi-slicks', () => {
  it('is what its record, and every page that asks it, puts it on', () => {
    expect(CARS[GT4]!.tyre.id).toBe('semi');
    expect(lapTyreOf(GT4)).toBe('semi');
    // An old car has no lap tyres of its own, nor has the generic car of a visitor's engine.
    expect(lapTyreOf('bmw-m3-e30')).toBe('street');
    expect(lapTyreOf(undefined)).toBe('street');
  });

  it('stops from 100 km/h within 10 % of the 34.4 m of auto motor und sport, and sooner than on street tyres', () => {
    // The figure is an excerpt nobody has checked (docs/research/tyres.md, [В]), hence the wide bound.
    expect(Math.abs(stopFrom100() / 34.4 - 1)).toBeLessThan(0.1);
    expect(stopFrom100()).toBeLessThan(stopFrom100('street'));
  });

  it('keeps its wheels under it on its own lap: such a car is sprung for the grip of its tyres', () => {
    const replay = replayLap(carLapChassis(GT4), lapOn(GT4, 'semi'), TYRES.semi);
    expect(replay.rolledOver).toBe(false);
    expect((Math.max(...replay.roll.map(Math.abs)) * 180) / Math.PI).toBeLessThan(4);
  }, 60_000);
});
