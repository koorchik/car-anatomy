// The live lap against the canonical one (stage C6c; whole-car plan, «the drive live», item 5): the flying lap's
// difference from L2 put down to the shifts, the driver off the limit, and the chassis and tyre dynamics. The three are
// pieces of one integral over the lap, so they add up to the measured difference to the integration grid's error.

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { lapDriveSpec } from '../src/car-designer/drive-lap.ts';
import { awdCarById } from '../src/data/awd-cars.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { setState, stateOf } from '../src/shared/state.ts';
import { Metres, Seconds } from '../src/shared/units.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { declutched } from '../src/vehicle/lap-driver.ts';
import { LapSplit, SHIFT_TAIL_S } from '../src/vehicle/lap-split.ts';
import { vehicleFrame } from '../src/vehicle/vehicle-frame.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';

const DT = 1 / 1000;
/** Two laps of a four-wheel-drive car are some 500 thousand steps of a bigger core: more than the default five seconds. */
const LAP_TIMEOUT = (id: string): number | undefined => (awdCarById(id) ? 300_000 : undefined);

describe.each(OVERVIEW_CARS)('the lap against L2 in the %s', (id) => {
  it('splits the flying lap into shifts, the driver off the limit and the chassis, adding up to the difference', () => {
    const d = driveOf(factoryBuild(id));
    const spec = lapDriveSpec(d, 1);
    const sim = new EngineSim(synthConfig(d.engine).sim);
    const load = new VehicleLoad(spec);
    sim.attach(new LoadedCrank(d.map, load));
    sim.startImmediately();
    const lap = load.lap!;
    // A drivetrain with both axles driven steps shorter than a millisecond (VehicleLoadSpec.maxStepS).
    const dt = spec.driveline ? spec.maxStepS : DT;
    for (let t = 0; t < 260 && lap.laps < 1; t += dt) sim.step(Seconds(dt));
    // The standing lap is no comparison: the frame keeps the split from the dash.
    expect(lap.laps).toBe(1);
    expect(lap.split.lastFlying).toBe(false);
    expect(vehicleFrame(load).lap!.splitShift).toBeNaN();
    for (let t = 0; t < 260 && lap.laps < 2; t += dt) sim.step(Seconds(dt));
    expect(lap.laps).toBe(2);
    const split = lap.split;
    expect(split.lastFlying).toBe(true);
    const [shift, offLimit, chassis] = split.last;
    const diff = lap.lastLap - spec.lap!.lapTimeS;
    expect(Math.abs(shift! + offLimit! + chassis! - diff)).toBeLessThan(0.05);
    // Every shift costs time against L2's instant ones.
    expect(shift!).toBeGreaterThan(0);
    const f = vehicleFrame(load).lap!;
    expect(f.splitShift + f.splitOffLimit + f.splitChassis).toBeCloseTo(shift! + offLimit! + chassis!, 9);
  }, LAP_TIMEOUT(id));
});

describe('the lap split', () => {
  it('puts each step down to one set: a shift and its tail first, then the busiest tyre against the limit', () => {
    // L2 at 20 m/s round a 100 m loop; the live car at 16 m/s, so every metre loses 1/16 − 1/20 s.
    const split = new LapSplit(new Float32Array(100).fill(20), Metres(1), Metres(100));
    const loss = 1 / 16 - 1 / 20;
    split.start(Seconds(0), Metres(0));
    const dt = 0.01;
    let t = 0;
    let s = 0;
    const run = (seconds: number, shifting: boolean, usage: number): void => {
      for (let i = 0; i < Math.round(seconds / dt); i++) {
        t += dt;
        s = (s + 16 * dt) % 100;
        split.add(Seconds(t), Metres(s));
        split.classify(Seconds(t), shifting, usage);
      }
    };
    run(1, false, 0.5);
    run(0.3, true, 0.5);
    run(1, false, 0.99);
    run(0.25, false, 0.99);
    split.close(true);
    const [shift, offLimit, chassis] = split.last;
    // A step's piece is known once the car has moved, and goes to the set the step before it was classified in: each
    // set's time is off by at most a step or two of the edges.
    const near = (x: number | undefined, seconds: number): void => expect(Math.abs(x! - 16 * loss * seconds)).toBeLessThan(16 * loss * 2.5 * dt);
    near(offLimit, 1);
    near(shift, 0.3 + SHIFT_TAIL_S);
    near(chassis, 1.25 - SHIFT_TAIL_S);
    expect(split.liveLast - split.l2Last).toBeCloseTo(shift! + offLimit! + chassis!, 9);
    // The line goes round: the distance wraps without a lap's worth of metres.
    expect(split.l2Last).toBeCloseTo((16 * 2.55) / 20, 6);
  });

  it('counts as a shift every way the drive from the engine is broken, not only the auto clutch', () => {
    const engaged = { phase: 'engaged' as const, clamp: 1, target: 2, sleeve: 2 };
    expect(declutched(engaged)).toBe(false);
    expect(declutched({ ...engaged, phase: 'opening' })).toBe(true);
    // The auto clutch off: the phase stays 'engaged' while the visitor's own pedal opens the clutch.
    expect(declutched({ ...engaged, clamp: 0.4 })).toBe(true);
    // A clutchless shift with the visitor's lever: the old sleeve is out, the new one not yet in.
    expect(declutched({ ...engaged, target: 3, sleeve: -1 })).toBe(true);
    // Coasting in neutral by choice is no shift.
    expect(declutched({ ...engaged, target: -1, sleeve: -1 })).toBe(false);
  });

  it('goes on from a snapshot as from the lap itself', () => {
    const a = new LapSplit(new Float32Array(50).fill(30), Metres(2), Metres(100));
    a.start(Seconds(1), Metres(10));
    a.classify(Seconds(1.1), true, 0);
    a.add(Seconds(1.1), Metres(12.5));
    const b = new LapSplit(new Float32Array(50).fill(30), Metres(2), Metres(100));
    setState(b, stateOf(a));
    for (const x of [a, b]) {
      x.classify(Seconds(1.15), false, 0.97);
      x.add(Seconds(1.2), Metres(15));
      x.close(false);
    }
    expect(Array.from(b.last)).toEqual(Array.from(a.last));
    expect(b.lastFlying).toBe(false);
  });
});
