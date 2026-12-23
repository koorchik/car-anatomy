// What the scene 'Heat' (stage B5b) needs of the core: brakes with other discs, pads and fluid, a car with a load, the
// heat's ways in the record, and a first lap that comes before the rest of the run.

import { describe, expect, it, vi } from 'vitest';
import { changedBrakes, solidDisc } from '../src/brakes/change.ts';
import { HEAT_STRIDE, newHeatMoment, sampleHeat, type HeatRecord } from '../src/brakes/runs/heat-record.ts';
import { withLoad } from '../src/brakes/runs/quasi.ts';
import { serveRuns, type RunAnswer } from '../src/brakes/runs/serve.ts';
import { specProblems, type DiscBrake } from '../src/brakes/spec.ts';
import { heatBody } from '../src/brakes/thermal.ts';
import { Kg, S } from '../src/brakes/units.ts';
import { heatCarOf, heatRunOf, type HeatRequest } from '../src/data/brake-heat.ts';
import { BRAKE_RECORDS } from '../src/data/brake-records.ts';

const GT4 = 'porsche-718-cayman-gt4';
const E30 = 'bmw-m3-e30';
const TWO_LAPS: HeatRequest = { car: GT4, tyre: 'semi', run: { kind: 'laps', laps: 2, pace: 0.7 }, heat: { stand: S(60) } };

describe('changed brakes', () => {
  it('are the record itself without a change, and can be built with any', () => {
    for (const { spec } of BRAKE_RECORDS) {
      expect(changedBrakes(spec)).toBe(spec);
      for (const solid of [false, true]) {
        for (const face of ['plain', 'drilled', 'dimpled', 'grooved'] as const) {
          expect(specProblems(changedBrakes(spec, { solid, face, pad: 'race', fluid: { kind: 'DOT 5.1', water: 0.037 } }))).toEqual([]);
        }
      }
    }
  });

  it('make a solid disc of the same iron, faces and pads, with no channel for the air', () => {
    const disc = BRAKE_RECORDS.find((r) => r.car === GT4)!.spec.front as DiscBrake;
    const [vented, solid] = [heatBody(disc), heatBody(solidDisc(disc))];
    expect(solid.mass).toBeCloseTo(vented.mass, 9);
    expect(solid.rubbed).toBe(vented.rubbed);
    expect(solid.vanes).toBe(0);
    expect(vented.vanes).toBeGreaterThan(0);
  });

  it('leave a drum alone', () => {
    const luaz = BRAKE_RECORDS.find((r) => r.spec.front.kind === 'drum')!.spec;
    expect(changedBrakes(luaz, { solid: true, face: 'grooved', pad: 'race' }).front).toBe(luaz.front);
  });
});

describe('a load over the rear axle', () => {
  it('adds its weight to the rear wheels alone', () => {
    const car = heatCarOf(E30);
    const heavy = withLoad(car, Kg(150));
    expect(heavy.grip.massKg).toBe(car.grip.massKg + 150);
    expect(heavy.grip.massKg * heavy.grip.frontShare).toBeCloseTo(car.grip.massKg * car.grip.frontShare, 9);
  });

  it('heats the brakes more', () => {
    const run = { kind: 'stops', stops: 3 } as const;
    const [light, heavy] = [0, 200].map((rearLoadKg) => heatRunOf({ car: E30, run, rearLoadKg }).finish());
    expect(heavy!.result.stops[2]!.after[0]).toBeGreaterThan(light!.result.stops[2]!.after[0] + 5);
  });
});

describe('the record of the heat', () => {
  const run = heatRunOf(TWO_LAPS);
  const record = run.finish();

  it('has the temperatures inwards through the cheek and the heat on its ways', () => {
    const at = sampleHeat(record, record.result.laps[0]!.seconds, newHeatMoment());
    const brake = run.system.heat[0]!;
    const end = sampleHeat(record, Infinity, newHeatMoment());
    expect(end.third[0]).toBeCloseTo(brake.through(1 / 3), 3);
    expect(end.inside[0]).toBeCloseTo(brake.through(1), 3);
    expect(end.toFluid[0]).toBeCloseTo(brake.flows.fluid, 2);
    expect(at.toVanes[0]).toBeGreaterThan(at.toLight[0]!);
    // Standing, the fluid still takes heat while the vanes have only the air's own rise.
    expect(end.toFluid[0]).toBeGreaterThan(0);
    expect(end.toVanes[0]).toBeLessThan(at.toVanes[0]! / 5);
  });

  it('gives its first lap before the rest, with the samples of the whole', () => {
    const other = heatRunOf(TWO_LAPS);
    expect(other.early()).toBeNull();
    while (!other.early()) other.advance(0);
    const part = other.early()!;
    expect(part.result.laps).toHaveLength(1);
    expect(part.result.standsAt).toBeNull();
    expect(part.samples).toBeLessThan(record.samples);
    const same = (part.samples - 1) * HEAT_STRIDE;
    expect(part.data.subarray(0, same)).toEqual(record.data.subarray(0, same));
    // The part keeps its figures while the run goes on.
    other.finish();
    expect(part.result.laps).toHaveLength(1);
  });

  it('comes from the queue as a part once and then whole', async () => {
    const answers: Array<RunAnswer<HeatRecord>> = [];
    const scope = { onmessage: null as ((e: { data: unknown }) => void) | null, postMessage: (a: RunAnswer<HeatRecord>) => void answers.push(a) };
    vi.stubGlobal('self', scope);
    try {
      serveRuns(heatRunOf);
      scope.onmessage!({ data: { id: 7, request: { ...TWO_LAPS, run: { kind: 'laps', laps: 8, pace: 0.7 } } } });
      await vi.waitFor(() => expect(answers.some((a) => 'record' in a)).toBe(true), { timeout: 20000 });
    } finally {
      vi.unstubAllGlobals();
    }
    expect(answers.map((a) => Object.keys(a)[1])).toEqual(['part', 'record']);
  });
});
