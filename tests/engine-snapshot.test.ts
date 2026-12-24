// EngineSim.snapshot and restore: a copy of the engine, on any kind of load, that takes the other's state goes on as it
// does, to the bit. The hand-over between the audio thread and the main thread is that and nothing else, so a field of
// state left out of a snapshot is heard as a jolt; the two copies' own fields are compared one by one to find it.
import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { lapDriveSpec } from '../src/car-designer/drive-lap.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { buildAnyDrive, buildAutomaticDrive, buildCvtDrive, buildPowerSplitDrive } from '../src/data/car-drive.ts';
import { ENGINE_VARIANTS } from '../src/data/engine-variants.ts';
import { engineById, ENGINES } from '../src/data/engines.ts';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { automaticLoadSpec } from '../src/drivetrain/automatic-car.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { cvtLoadSpec } from '../src/drivetrain/cvt-car.ts';
import { hybridLoadSpec } from '../src/drivetrain/power-split-car.ts';
import { sizeAbsorber } from '../src/engine/dyno-load.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { LoadCommand, LoadSpec } from '../src/engine/load.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { createLoad } from '../src/engine/loads.ts';
import { EngineSim } from '../src/engine/sim.ts';
import type { EngineSpec } from '../src/engine/spec.ts';
import type { EngineTorqueMap } from '../src/engine/torque-map.ts';
import { lapTraceSpec } from '../src/vehicle/lap-trace-load.ts';
import type { CarId } from '../src/data/ids.ts';
import { Seconds } from '../src/shared/units.ts';

const H = 1 / 3000;

/**
 * What a copy keeps to itself: the sums of readings since the last report, scratch written anew each step before it is
 * read, and what is built from the same description on both sides.
 */
const OWN = new Set(['sum', 'request', 'rippleLoad', 'params', 'spec', 'map', 'load', 'crank', 'vvt']);

/** Every field of an engine and its crank by its path. A load that is itself a machine is compared by its snapshot. */
function fields(at: object, path: string, out: Record<string, unknown> = {}): Record<string, unknown> {
  for (const [key, value] of Object.entries(at)) {
    if (OWN.has(key)) continue;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) fields(value as object, `${path}.${key}`, out);
    else out[`${path}.${key}`] = value;
  }
  return out;
}

const state = (sim: EngineSim): Record<string, unknown> => ({
  ...fields(sim, 'sim'),
  ...(sim.crank ? fields(sim.crank, 'crank') : {}),
  ...(sim.crank && ['dyno', 'lap-trace'].includes((sim.crank.load as unknown as { spec: { kind?: string } }).spec.kind ?? '') ? fields(sim.crank.load, 'load') : {}),
  load: sim.crank?.load.snapshot?.(),
});

interface Case {
  name: string;
  engine: string | EngineSpec;
  load?: LoadSpec;
  map?: EngineTorqueMap;
  /** Seconds to drive before the hand-over, and what the driver does at its start and at `then` seconds. */
  seconds: number;
  pedal: number;
  commands?: LoadCommand[];
  first?: LoadCommand[];
  then?: { at: number; do: (sim: EngineSim) => void };
}

const command = (c: object): LoadCommand => c as LoadCommand;
const turbo = ENGINES.find((e) => e.aspiration === 'turbo')!;
const turboMap = catalogueTorqueMap(turbo);
const resting = Object.entries(ENGINE_VARIANTS)
  .flatMap(([page, v]) => v.variants.map((x) => engineById(`${page}/${x.id}`)!))
  .find((e) => e.vvt?.deactivation)!;
const civic = buildAnyDrive('civic-type-r-fk8');
const m3 = buildAnyDrive('bmw-m3-e46');
/** Cars of the overview's drive, whose load has a driver of its own: the straight's run or the lap. */
const straight = (id: CarId): Pick<Case, 'engine' | 'load' | 'map'> => {
  const d = driveOf(factoryBuild(id));
  return { engine: d.engine.spec, load: d.spec, map: d.map };
};
const lapCar = driveOf(factoryBuild('civic-type-r-fk8'));
const launch = command({ kind: 'vehicle', action: 'launch', on: true });
const supra = buildAutomaticDrive('toyota-gr-supra-a90')!;
const forester = buildCvtDrive('subaru-forester-sj')!;
const prius = buildPowerSplitDrive('toyota-prius-xw30')!;
const dyno = sizeAbsorber(turboMap, 'eddy');

const CASES: Case[] = [
  { name: 'free, just fired and flaring', engine: turbo.id, seconds: 0.5, pedal: 0 },
  { name: 'free, a cylinder set resting', engine: resting.id, seconds: 6, pedal: 0.2 },
  { name: 'free, on the limiter', engine: 'i4', seconds: 4, pedal: 1 },
  { name: 'on the dyno, held', engine: turbo.id, load: dyno, map: turboMap, seconds: 3, pedal: 0.8, commands: [command({ kind: 'dyno', action: 'hold', rpm: 3500, throttle: null })] },
  { name: 'on the dyno, in a sweep', engine: turbo.id, load: dyno, map: turboMap, seconds: 4, pedal: 0, commands: [command({ kind: 'dyno', action: 'sweep', fromRpm: 2000, toRpm: 5500, rate: 400, throttle: 1 })] },
  { name: 'on the lap', engine: turbo.id, load: lapTraceSpec(turboMap), map: turboMap, seconds: 2, pedal: 0, commands: [command({ kind: 'lap-trace', action: 'follow', rpm: 3500, rate: 800, throttle: 0.9 })] },
  { name: 'in a turbo car on boost', engine: civic.car.engine, load: vehicleLoadSpec(civic), map: civic.map, seconds: 2, pedal: 0.9, commands: [command({ kind: 'vehicle', action: 'gear', gear: '2' })] },
  {
    name: 'in a turbo car, a moment after the pedal is let go',
    engine: civic.car.engine,
    load: vehicleLoadSpec(civic),
    map: civic.map,
    seconds: 3,
    pedal: 0.9,
    commands: [command({ kind: 'vehicle', action: 'gear', gear: '2' })],
    then: { at: 2.9, do: (sim) => (sim.pedal = 0) },
  },
  {
    name: 'in a car whose robot shifts down for the driver',
    engine: m3.car.engine,
    load: vehicleLoadSpec(m3),
    map: m3.map,
    seconds: 4.1,
    pedal: 0.9,
    commands: [command({ kind: 'vehicle', action: 'amt', on: true }), command({ kind: 'vehicle', action: 'gear', gear: '2' })],
    then: { at: 4, do: (sim) => sim.crank!.load.command(command({ kind: 'vehicle', action: 'gear', gear: '1' })) },
  },
  { name: 'on the straight\'s run, the clutch still slipping', ...straight('civic-type-r-fk8'), seconds: 0.4, pedal: 0, commands: [launch] },
  { name: 'on the straight\'s run, between two gears', ...straight('civic-type-r-fk8'), seconds: 3, pedal: 0, commands: [launch] },
  { name: 'on the straight\'s run in a car with two clutches', ...straight('porsche-718-cayman-gt4'), seconds: 2, pedal: 0, commands: [launch] },
  { name: 'on the lap with its driver', engine: lapCar.engine.spec, load: lapDriveSpec(lapCar), map: lapCar.map, seconds: 5, pedal: 0 },
  { name: 'in an automatic', engine: supra.car.engine, load: automaticLoadSpec(supra), map: supra.map, seconds: 1.3, pedal: 0.7, first: [command({ kind: 'automatic', action: 'select', selector: 'P' })], commands: [command({ kind: 'automatic', action: 'select', selector: 'D' })] },
  { name: 'in a car with a CVT', engine: forester.engine, load: cvtLoadSpec(forester), map: forester.map, seconds: 1.3, pedal: 0.7, commands: [command({ kind: 'cvt', action: 'pedal', value: 0.7 })] },
  { name: 'in a hybrid', engine: prius.engine, load: hybridLoadSpec(prius), map: prius.map, seconds: 1.3, pedal: 0, commands: [command({ kind: 'hybrid', action: 'pedal', value: 0.7 })] },
];

describe('a copy of the engine that takes the state of the other', () => {
  it.each(CASES)('$name: goes on bit for bit', (c) => {
    const params = synthConfig(buildEngine(typeof c.engine === 'string' ? engineById(c.engine)! : c.engine)).sim;
    const make = (): EngineSim => {
      const sim = new EngineSim(params);
      if (c.load) sim.attach(new LoadedCrank(c.map!, createLoad(c.load)));
      return sim;
    };
    const go = (sim: EngineSim, seconds: number): void => {
      for (let i = 0, n = Math.round(seconds / H); i < n; i++) sim.step(Seconds(H));
    };
    const a = make();
    for (const cmd of c.first ?? []) a.crank!.load.command(cmd);
    a.start();
    go(a, c.load ? 1.5 : 0);
    for (const cmd of c.commands ?? []) a.crank!.load.command(cmd);
    a.pedal = c.pedal;
    go(a, c.then?.at ?? c.seconds);
    if (c.then) {
      c.then.do(a);
      go(a, c.seconds - c.then.at);
    }

    // The other copy stood still since the engine was started, as Drive's does, and gets the state over postMessage.
    const b = make();
    b.start();
    go(b, 0.05);
    b.pedal = a.pedal;
    b.restore(structuredClone(a.snapshot()));
    expect(state(b)).toEqual(state(a));
    go(a, 1);
    go(b, 1);
    expect(state(b)).toEqual(state(a));
  }, 60_000);

  it('the cases reach what a hand-over could lose: boost, a flare, resting cylinders, the limiter', () => {
    const after = (id: string, seconds: number, pedal: number): EngineSim => {
      const sim = new EngineSim(synthConfig(buildEngine(engineById(id)!)).sim);
      sim.start();
      sim.pedal = pedal;
      for (let i = 0; i < seconds / H; i++) sim.step(Seconds(H));
      return sim;
    };
    expect(after(resting.id, 6, 0.2).valves.state.off.length).toBeGreaterThan(0);
    expect((after('i4', 4, 1) as unknown as { limiter: boolean }).limiter).toBe(true);
    expect((after(turbo.id, 0.5, 0) as unknown as { catchFlare: number }).catchFlare).toBeGreaterThan(0.1);
  });
});
