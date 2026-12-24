// The engine on a replayed lap (src/vehicle/lap-trace-load.ts, stage C3a): on the Civic's canonical lap the boost at
// full throttle comes up to at least 90 % of the dyno's at the same revs, the revs follow the trace within 0.3 s, and
// the old way of holding the revs (EngineSim.lockedRpm) is shown to have no boost at all, which is why the load exists.

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { DynoLoad, sizeAbsorber } from '../src/engine/dyno-load.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { createLoad } from '../src/engine/loads.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim, type SimParams } from '../src/engine/sim.ts';
import type { EngineTorqueMap } from '../src/engine/torque-map.ts';
import { lapFor } from '../src/lubrication/scenario.ts';
import { CrankRpm, RpmPerS, Seconds } from '../src/shared/units.ts';
import { newLapSample, sampleLap, type LapTrace } from '../src/vehicle/lap.ts';
import { LapTraceLoad, lapTraceSpec, type LapTraceReadings } from '../src/vehicle/lap-trace-load.ts';
import { lapFollowAt, newLapFollow } from '../src/vehicle/lap-trace-follow.ts';

const DT = 1 / 2000;
/** How often the page sends the lap's revs, s (the oil page's sound updates). */
const COMMAND_EVERY_S = 0.05;
const READ_EVERY_S = 0.01;

const CIVIC = SUMP_CARS.find((c) => c.car === 'civic-type-r-fk8')!;
const spec = engineById(CIVIC.engineId)!;
const map: EngineTorqueMap = catalogueTorqueMap(spec);
const params: SimParams = synthConfig(buildEngine(spec)).sim;
const trace: LapTrace = lapFor(designFromSpec(spec), engineFacts(CIVIC.engineId) ?? null, CIVIC.vehicle, 'street');

const idling = (): EngineSim => {
  const sim = new EngineSim(params);
  sim.start();
  for (let i = 0; i < 2 / DT; i++) sim.step(Seconds(DT));
  return sim;
};

/** Manifold pressure the dyno holds at full throttle and this speed, bar over atmospheric: the steady boost. */
function dynoBoost(rpm: number): number {
  const sim = idling();
  const load = new DynoLoad(sizeAbsorber(map, 'eddy'));
  const crank = new LoadedCrank(map, load);
  sim.attach(crank);
  load.command({ kind: 'dyno', action: 'hold', rpm: CrankRpm(rpm), throttle: 1, keep: true });
  for (let i = 0; i < 6 / DT; i++) sim.step(Seconds(DT));
  crank.readings();
  for (let i = 0; i < 1 / DT; i++) sim.step(Seconds(DT));
  return crank.readings().manifoldBar;
}

interface LapRun {
  /** Every READ_EVERY_S: the engine's speed, the trace's at that moment, its throttle, the manifold's boost, bar. */
  rpm: Float64Array;
  traceRpm: Float64Array;
  throttle: Float64Array;
  boost: Float64Array;
}

/** One canonical lap of the Civic with its engine on the lap-trace load, the page's way: a command every 50 ms. */
function runLap(): LapRun {
  const sim = idling();
  const load = new LapTraceLoad(lapTraceSpec(map));
  const crank = new LoadedCrank<LapTraceReadings>(map, load);
  sim.attach(crank);
  const n = Math.floor(trace.lapTime / READ_EVERY_S);
  const out: LapRun = { rpm: new Float64Array(n), traceRpm: new Float64Array(n), throttle: new Float64Array(n), boost: new Float64Array(n) };
  const follow = newLapFollow();
  const smp = newLapSample();
  let t = 0;
  let k = 0;
  let next = 0;
  for (let i = 0; i < Math.round(trace.lapTime / DT) && k < n; i++) {
    if (t >= next) {
      lapFollowAt(trace, Seconds(t), follow);
      load.command({ kind: 'lap-trace', action: 'follow', rpm: follow.rpm, rate: follow.rate, throttle: follow.throttle });
      next += COMMAND_EVERY_S;
    }
    sim.step(Seconds(DT));
    t += DT;
    if (t >= (k + 1) * READ_EVERY_S) {
      sampleLap(trace, Seconds(t), smp);
      out.rpm[k] = sim.rpm;
      out.traceRpm[k] = smp.rpm;
      out.throttle[k] = smp.throttle;
      out.boost[k] = crank.readings().manifoldBar;
      k++;
    }
  }
  return out;
}

/** Stretches of full throttle on the lap, as [first, end) indices of READ_EVERY_S. */
function wideOpen(run: LapRun, minS: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let i = 0;
  while (i < run.throttle.length) {
    if (run.throttle[i]! < 0.999) {
      i++;
      continue;
    }
    let j = i;
    while (j < run.throttle.length && run.throttle[j]! >= 0.999) j++;
    if ((j - i) * READ_EVERY_S >= minS) out.push([i, j]);
    i = j;
  }
  return out;
}

describe('the lap-trace load on the Civic\'s canonical lap', () => {
  const run = runLap();
  const grid: number[] = [];
  for (let rpm = 2000; rpm <= map.limitRpm - 200; rpm += 500) grid.push(rpm);
  const steady = grid.map(dynoBoost);
  const dynoAt = (rpm: number): number => {
    if (rpm <= grid[0]!) return steady[0]!;
    for (let i = 1; i < grid.length; i++) {
      if (rpm <= grid[i]!) return steady[i - 1]! + ((steady[i]! - steady[i - 1]!) * (rpm - grid[i - 1]!)) / (grid[i]! - grid[i - 1]!);
    }
    return steady[steady.length - 1]!;
  };

  it('is a turbo engine with real boost on the dyno', () => {
    expect(map.boostKind).toBe('turbo');
    expect(Math.min(...steady)).toBeGreaterThan(0.8);
  });

  it('comes up to at least 90 % of the dyno\'s boost at the same revs on every long stretch of full throttle', () => {
    const stretches = wideOpen(run, 1.5);
    // The start, the straights and the fast arc.
    expect(stretches.length).toBeGreaterThanOrEqual(3);
    for (const [i, j] of stretches) {
      // From a second in: the turbo spools up from part load or from the gear change before.
      let least = Infinity;
      for (let q = i + Math.round(1 / READ_EVERY_S); q < j; q++) least = Math.min(least, run.boost[q]! / dynoAt(run.rpm[q]!));
      expect(least, `full throttle from ${(i * READ_EVERY_S).toFixed(1)} s`).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('follows the trace\'s revs with a lag of at most 0.3 s', () => {
    const n = run.rpm.length;
    const skip = Math.round(1 / READ_EVERY_S);
    let best = 0;
    let bestRms = Infinity;
    for (let d = 0; d <= Math.round(0.6 / READ_EVERY_S); d++) {
      let sum = 0;
      for (let i = skip; i < n; i++) sum += (run.rpm[i]! - run.traceRpm[i - d]!) ** 2;
      const rms = Math.sqrt(sum / (n - skip));
      if (rms < bestRms) {
        bestRms = rms;
        best = d;
      }
    }
    expect(best * READ_EVERY_S).toBeLessThanOrEqual(0.3);
    // And closely: the engine runs within a couple of hundred rpm of the lap on the whole.
    expect(bestRms).toBeLessThan(200);
  });

  it('is what the old way lacked: the revs held through lockedRpm leave the turbine still', () => {
    const sim = idling();
    sim.pedal = 1;
    sim.lockedRpm = CrankRpm(5000);
    for (let i = 0; i < 4 / DT; i++) sim.step(Seconds(DT));
    expect(sim.boost).toBeLessThan(0.05);
    expect(dynoAt(5000)).toBeGreaterThan(0.8);
  });

  it('lets go on "off": the engine comes back to idle on its own', () => {
    const sim = idling();
    const load = createLoad(lapTraceSpec(map));
    sim.attach(new LoadedCrank(map, load));
    load.command({ kind: 'lap-trace', action: 'follow', rpm: CrankRpm(5000), rate: RpmPerS(0), throttle: 0.6 });
    for (let i = 0; i < 2 / DT; i++) sim.step(Seconds(DT));
    expect(Math.abs(sim.rpm - 5000)).toBeLessThan(100);
    load.command({ kind: 'lap-trace', action: 'off' });
    sim.pedal = 0;
    for (let i = 0; i < 6 / DT; i++) sim.step(Seconds(DT));
    expect(Math.abs(sim.rpm - params.idleRpm)).toBeLessThan(150);
  });

  it('does not push-start an engine that is off: the lap comes before the audio starts it', () => {
    const sim = new EngineSim(params);
    const load = new LapTraceLoad(lapTraceSpec(map));
    sim.attach(new LoadedCrank(map, load));
    for (let i = 0; i < 0.5 / DT; i++) {
      if (i % 100 === 0) load.command({ kind: 'lap-trace', action: 'follow', rpm: CrankRpm(5000), rate: RpmPerS(0), throttle: 1 });
      sim.step(Seconds(DT));
    }
    expect(sim.state).toBe('off');
    expect(sim.rpm).toBeLessThan(1);
    // Started, it idles first and only then takes the lap's revs.
    sim.start();
    for (let i = 0; i < 2 / DT; i++) {
      if (i % 100 === 0) load.command({ kind: 'lap-trace', action: 'follow', rpm: CrankRpm(5000), rate: RpmPerS(0), throttle: 1 });
      sim.step(Seconds(DT));
    }
    expect(sim.state).toBe('running');
    expect(Math.abs(sim.rpm - 5000)).toBeLessThan(100);
  });
});
