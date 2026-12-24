// The oil live (stage C6b; whole-car plan, «the drive live»): LubeRunner.stepLive, fed by LiveOilFeed from the frames
// of a drive, runs the oil page's own physics, so a lap recorded at 60 frames a second gives the oil page's run of that
// lap to 1 %. And the body's roll, which the drive adds to gravity in the engine's frame, is a small correction: the
// surface turns by the roll itself, a few degrees, against the 45° it takes at 1 g.

import { describe, expect, it } from 'vitest';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { DT } from '../src/lubrication/constants.ts';
import { bodyFelt, LiveOilFeed, surfaceAngle, type LiveOilPoint } from '../src/lubrication/live.ts';
import { LubeRunner, runLubrication, type LiveOil } from '../src/lubrication/run.ts';
import { setupFor } from '../src/lubrication/scenario.ts';
import { catalogueChassis } from '../src/suspension-designer/catalogue.ts';
import { buildChassis } from '../src/suspension/chassis.ts';
import { rollModel } from '../src/suspension/roll-model.ts';
import { newLapSample, sampleLap } from '../src/vehicle/lap.ts';
import { CrankRpm, DEG_PER_RAD, G, MetresPerS2, Radians, Seconds } from '../src/shared/units.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';

describe('the oil live', () => {
  const { perf } = driveOf(factoryBuild('civic-type-r-fk8'));
  const engine = perf.engine;
  const trace = perf.lap;
  const choice = { kind: engine.systems.sump, oilDeltaL: 0, accumulator: false, place: engine.systems.well?.place ?? 'middle' } as const;
  const setup = setupFor(engine.engine, engine.systems, perf.vehicle, choice);
  const offline = runLubrication(setup, trace);

  it('stepLive on a lap recorded at 60 frames a second gives the oil page\'s run of that lap to 1 %', () => {
    const feed = new LiveOilFeed(new LubeRunner(setup, null, false));
    const smp = newLapSample();
    const kept: Array<Pick<LiveOil, 'pressure' | 'boxL' | 'slopeX' | 'immersion'>> = [];
    const lapSteps = offline.count;
    const keep = (now: LiveOil): void => {
      if (feed.steps > lapSteps) kept.push({ pressure: now.pressure, boxL: now.boxL, slopeX: now.slopeX, immersion: now.immersion });
    };
    // The page's frames: the simulation's clock and the car's state at each, the second lap after the first.
    for (let k = 0; k * (1 / 60) <= 2 * trace.lapTime + 0.05; k++) {
      const time = k / 60;
      sampleLap(trace, Seconds(time % trace.lapTime), smp);
      feed.push({ time: Seconds(time), rpm: smp.rpm, throttle: smp.throttle, axF: smp.axF, ayF: smp.ayF, avF: smp.avF }, keep);
    }
    expect(kept.length).toBeGreaterThanOrEqual(lapSteps - 1);
    const range = (a: ArrayLike<number>): number => Math.max(...Array.from(a)) - Math.min(...Array.from(a));
    const pRange = Math.max(...Array.from(offline.pressure));
    const boxRange = Math.max(1e-3, range(offline.boxL));
    const slopeRange = Math.max(1e-3, range(offline.slopeX));
    let worstP = 0;
    let worstBox = 0;
    let worstSlope = 0;
    for (let i = 0; i < lapSteps - 1; i++) {
      const live = kept[i]!;
      worstP = Math.max(worstP, Math.abs(live.pressure - offline.pressure[i]!) / pRange);
      worstBox = Math.max(worstBox, Math.abs(live.boxL - offline.boxL[i]!) / boxRange);
      worstSlope = Math.max(worstSlope, Math.abs(live.slopeX - offline.slopeX[i]!) / slopeRange);
    }
    expect(worstP).toBeLessThan(0.01);
    expect(worstBox).toBeLessThan(0.01);
    expect(worstSlope).toBeLessThan(0.01);
    const minLive = Math.min(...kept.map((k) => k.pressure));
    expect(Math.abs(minLive / offline.summary.minPressure - 1)).toBeLessThan(0.01);
  });

  it('steps once every 10 ms of the simulation\'s clock, however the frames come', () => {
    const feed = new LiveOilFeed(new LubeRunner(setup, null, false));
    const p: LiveOilPoint = { time: Seconds(0), rpm: CrankRpm(3000), throttle: 0.5, axF: MetresPerS2(0), ayF: MetresPerS2(5), avF: MetresPerS2(0) };
    feed.push(p);
    for (const dt of [0.004, 0.033, 0.016, 0.1, 0.0005, 0.25]) {
      p.time = Seconds(p.time + dt);
      feed.push(p);
    }
    expect(feed.steps).toBe(Math.floor(p.time / DT + 1e-9) + 1);
    // A jump back (a new drive) settles it again.
    feed.push({ ...p, time: Seconds(0) });
    expect(feed.now.pressure).toBeGreaterThan(0);
  });

  it('a live runner settles from the car as it is: a surface square to the felt gravity in a long corner', () => {
    const runner = new LubeRunner(setup, null, false);
    runner.startLive({ rpm: CrankRpm(5000), throttle: 0.6, axF: MetresPerS2(0), ayF: G, avF: MetresPerS2(0) });
    for (let i = 0; i < 300; i++) runner.stepLive({ rpm: CrankRpm(5000), throttle: 0.6, axF: MetresPerS2(0), ayF: G, avF: MetresPerS2(0) });
    expect(Math.abs(runner.now.slopeX) + Math.abs(runner.now.slopeZ)).toBeGreaterThan(0.5);
  });
});

describe('the body roll in the engine\'s gravity', () => {
  it('leaves the accelerations alone on a level body, and turns gravity with the body', () => {
    const out = { ax: MetresPerS2(0), ay: MetresPerS2(0), av: MetresPerS2(0) };
    bodyFelt(MetresPerS2(2), MetresPerS2(-3), MetresPerS2(0.5), Radians(0), Radians(0), out);
    expect(out.ax).toBeCloseTo(2, 12);
    expect(out.ay).toBeCloseTo(-3, 12);
    expect(out.av).toBeCloseTo(0.5, 12);
    // A body rolled out of a left turn (left side up) feels more of the turn; one pitched nose down under braking more
    // of the stop.
    expect(bodyFelt(MetresPerS2(0), MetresPerS2(5), MetresPerS2(0), Radians(0.05), Radians(0), out).ay).toBeGreaterThan(5);
    expect(bodyFelt(MetresPerS2(-5), MetresPerS2(0), MetresPerS2(0), Radians(0), Radians(0.03), out).ax).toBeLessThan(-5);
    // The felt gravity keeps its size: the body turns it, it does not grow.
    bodyFelt(MetresPerS2(3), MetresPerS2(4), MetresPerS2(0), Radians(0.04), Radians(-0.02), out);
    expect(Math.hypot(out.ax, out.ay, G + out.av)).toBeCloseTo(Math.hypot(3, 4, G), 9);
  });

  it.each(OVERVIEW_CARS)('is small in the %s: the surface turns by the roll, a few degrees against 45° at 1 g', (id) => {
    const { perf } = driveOf(factoryBuild(id));
    const roll = Math.abs(rollModel(buildChassis(catalogueChassis(perf.chassisDesign!))).gradient) * G;
    const level = surfaceAngle(G, Radians(0));
    const leaning = surfaceAngle(G, Radians(roll));
    expect(level * DEG_PER_RAD).toBeCloseTo(45, 9);
    const correction = (leaning - level) * DEG_PER_RAD;
    expect(correction).toBeCloseTo(roll * DEG_PER_RAD, 9);
    expect(correction).toBeGreaterThan(0.5);
    expect(correction).toBeLessThan(6);
  });
});
