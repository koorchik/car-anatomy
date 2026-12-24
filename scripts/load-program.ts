// Every car the site can put on a crank, and one fixed program of driving for each kind of load: what load-hash.ts and
// tests/load-state.test.ts drive them through. The program works every command a load of that kind takes, and leaves it
// standing at CHANGED_AT, where the test hands the car to a copy nobody has driven: a state no command reaches by then is
// one the comparison cannot see.

import { synthConfig } from '../src/audio/synth.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { withOwnBrakes } from '../src/car-designer/drive-brakes.ts';
import { lapDriveSpec } from '../src/car-designer/drive-lap.ts';
import { withStability } from '../src/car-designer/drive-stability.ts';
import { withTyreHeat } from '../src/car-designer/drive-tyres.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { AUTOMATIC_CARS } from '../src/data/automatic-cars.ts';
import { AWD_CARS } from '../src/data/awd-cars.ts';
import { buildBikeDrive } from '../src/data/bike-drive.ts';
import { BIKES } from '../src/data/bikes.ts';
import { tractionCarOf } from '../src/data/brake-traction.ts';
import { buildAnyDrive, buildCarDrive, buildAutomaticDrive, buildCvtDrive, buildPowerSplitDrive } from '../src/data/car-drive.ts';
import { CARS, carById } from '../src/data/cars.ts';
import { CVT_CARS } from '../src/data/cvt-cars.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { driveModesOfCar } from '../src/data/drive-modes.ts';
import { OWN_DRIVELINES } from '../src/data/drivelines.ts';
import { engineById } from '../src/data/engines.ts';
import { HYBRID_CARS } from '../src/data/hybrid-cars.ts';
import { hasK2Car, k2Build } from '../src/data/k2-car.ts';
import { automaticLoadSpec } from '../src/drivetrain/automatic-car.ts';
import { bikeLoadSpec } from '../src/drivetrain/bike-runs.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { withModes } from '../src/drivetrain/control/drive-mode.ts';
import { cvtLoadSpec } from '../src/drivetrain/cvt-car.ts';
import { liftLoadSpec } from '../src/drivetrain/lift-load.ts';
import { hybridLoadSpec } from '../src/drivetrain/power-split-car.ts';
import { sizeAbsorber } from '../src/engine/dyno-load.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { AnyLoadReadings, CrankLoad, LoadSpec } from '../src/engine/load.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { createLoad } from '../src/engine/loads.ts';
import { EngineSim, type SimParams } from '../src/engine/sim.ts';
import type { EngineTorqueMap } from '../src/engine/torque-map.ts';
import { keysOf } from '../src/shared/keys.ts';
import { Celsius, CrankRpm, Radians, RpmPerS, Seconds } from '../src/shared/units.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { AutomaticLoad } from '../src/vehicle/automatic-load.ts';
import { BikeLoad } from '../src/vehicle/bike-load.ts';
import { CvtLoad } from '../src/vehicle/cvt-load.ts';
import { HybridLoad } from '../src/vehicle/hybrid-load.ts';
import { lapTraceSpec } from '../src/vehicle/lap-trace-load.ts';
import { VehicleLoad, type VehicleCommand, type VehicleLoadSpec } from '../src/vehicle/vehicle-load.ts';

export type AnyLoad = CrankLoad<AnyLoadReadings>;

/** One load on a running engine. */
export interface LoadRig {
  sim: EngineSim;
  load: AnyLoad;
}

export interface LoadCase {
  id: string;
  /** A new load on its own engine, which already runs. */
  make(): LoadRig;
}

/** The moment of the program, s, at which everything a visitor can set stands otherwise than in a new load. */
export const CHANGED_AT = 8.5;

/** The audio thread's step at 48 kHz, 16 samples, s. */
export const PROGRAM_DT = 1 / 3000;

const simParams = (engine: string): SimParams => synthConfig(buildEngine(engineById(engine)!)).sim;

const memo = <T>(make: () => T): (() => T) => {
  let made: { value: T } | null = null;
  return () => (made ??= { value: make() }).value;
};

interface Parts {
  spec: LoadSpec;
  map: EngineTorqueMap;
  engine: SimParams;
}

function rigOf({ map, engine }: Pick<Parts, 'map' | 'engine'>, load: AnyLoad): LoadRig {
  const sim = new EngineSim(engine);
  sim.attach(new LoadedCrank<AnyLoadReadings>(map, load));
  sim.startImmediately();
  return { sim, load };
}

const caseOf = (id: string, parts: () => Parts): LoadCase => {
  const made = memo(parts);
  return { id, make: () => rigOf(made(), createLoad(structuredClone(made().spec))) };
};

const ANTI_LOCK_CAR = 'porsche-718-cayman-gt4';
const LASH_CAR = 'bmw-m3-e30';

/** Every load of the site, by the car and the place it drives in. */
export function loadCases(): LoadCase[] {
  const cases: LoadCase[] = [];
  const engineOf = (car: string): SimParams => simParams(carById(car)!.engine);
  // The gearbox and drivetrain pages' car on the road, and the same car on the lift.
  const driven = [...Object.values(DRIVE_CARS).filter((d) => d.dynamics).map((d) => d.car), ...AWD_CARS.map((a) => a.car), ...OWN_DRIVELINES.filter((d) => d.driven === 'both' && 'gearbox' in d.power).map((d) => d.car)]
    // A car on an engine of its own that the catalogue has no page for drives on the whole chassis only (k2/ below).
    .filter((car) => engineById(carById(car)!.engine));
  for (const car of driven) {
    const cd = memo(() => buildAnyDrive(car));
    const modes = driveModesOfCar(car)?.modes;
    cases.push(caseOf(`road/${car}`, () => ({ spec: withModes(vehicleLoadSpec(cd()), modes), map: cd().map, engine: engineOf(car) })));
    cases.push(caseOf(`lift/${car}`, () => ({ spec: liftLoadSpec(cd()), map: cd().map, engine: engineOf(car) })));
  }
  // The demonstration of the shunt: the driveline has backlash.
  const slack = memo(() => buildCarDrive(LASH_CAR, { lashScale: 3 }));
  cases.push(caseOf(`lash/${LASH_CAR}`, () => ({ spec: vehicleLoadSpec(slack()), map: slack().map, engine: engineOf(LASH_CAR) })));
  // The overview's drive: the whole chassis on the straight and on the lap, on brakes and tyres that heat, with stability control where the car has it.
  for (const car of OVERVIEW_CARS) {
    const drive = memo(() => withTyreHeat(withStability(withOwnBrakes(driveOf(factoryBuild(car))))));
    const parts = (spec: VehicleLoadSpec): Parts => ({ spec, map: drive().map, engine: synthConfig(drive().engine).sim });
    cases.push(caseOf(`straight/${car}`, () => parts(drive().spec)));
    cases.push(caseOf(`launch/${car}`, () => parts(drive().spec)));
    cases.push(caseOf(`lap/${car}`, () => parts(lapDriveSpec(drive(), 0.95))));
  }
  // The four-wheel-drive runs on the whole chassis.
  for (const car of keysOf(CARS).filter(hasK2Car)) {
    const built = memo(() => k2Build({ car, lane: 'own' }).car);
    cases.push(caseOf(`k2/${car}`, () => ({ spec: withModes(built().load, driveModesOfCar(car)?.modes), map: built().map, engine: built().engine })));
  }
  const traction = memo(() => tractionCarOf(ANTI_LOCK_CAR, true));
  cases.push(caseOf(`traction/${ANTI_LOCK_CAR}`, () => ({ spec: traction().load, map: traction().map, engine: traction().engine })));
  for (const { car } of AUTOMATIC_CARS) {
    const ad = memo(() => buildAutomaticDrive(car));
    cases.push(caseOf(`automatic/${car}`, () => ({ spec: automaticLoadSpec(ad()), map: ad().map, engine: engineOf(car) })));
  }
  for (const { car } of CVT_CARS) {
    const cd = memo(() => buildCvtDrive(car));
    cases.push(caseOf(`cvt/${car}`, () => ({ spec: cvtLoadSpec(cd()), map: cd().map, engine: engineOf(car) })));
  }
  for (const { car } of HYBRID_CARS) {
    const pd = memo(() => buildPowerSplitDrive(car));
    cases.push(caseOf(`hybrid/${car}`, () => ({ spec: hybridLoadSpec(pd()), map: pd().map, engine: engineOf(car) })));
  }
  for (const { id } of BIKES) {
    const bd = memo(() => buildBikeDrive(id));
    // It never crosses threads, so it is no LoadSpec.
    cases.push({ id: `bike/${id}`, make: () => rigOf({ map: bd().map, engine: synthConfig(buildEngine(bd().engine)).sim }, new BikeLoad(bikeLoadSpec(bd()))) });
  }
  const bench = memo(() => k2Build({ car: 'porsche-macan-95b', lane: 'own' }).car);
  cases.push(caseOf('dyno/porsche-macan-95b', () => ({ spec: sizeAbsorber(bench().map, 'eddy'), map: bench().map, engine: bench().engine })));
  cases.push(caseOf('lap-trace/porsche-macan-95b', () => ({ spec: lapTraceSpec(bench().map), map: bench().map, engine: bench().engine })));
  return cases;
}

/** A thing to do at a moment of the program, s. */
type Act = readonly [t: number, act: () => void];

/** How many of the wheel spins, shifts and stops one drive has: the program of a car whose driver is the visitor. */
function vehicleActs({ sim, load }: LoadRig, car: VehicleLoad, launch: boolean): Act[] {
  type Say = VehicleCommand extends infer C ? (C extends unknown ? Omit<C, 'kind'> : never) : never;
  const say = (c: Say): void => load.command({ kind: 'vehicle', ...c });
  const { spec } = car;
  if (launch) return [[0.5, () => say({ action: 'launch', on: true })]];
  const weather = { air: Celsius(10), road: Celsius(35) };
  const last = spec.modes?.at(-1)?.id ?? 'none';
  return [
    [0.1, () => { say({ action: 'brakeControl', edl: true, vectoring: true }); say({ action: 'range', range: 'low' }); say({ action: 'amt', on: true }); }],
    [0.2, () => { say({ action: 'tyreHeat', on: true, ...weather }); if (car.brakes) car.brakes.system.water = 0.02; }],
    [0.3, () => { say({ action: 'dctAuto', on: false }); say({ action: 'gear', gear: '1' }); sim.pedal = 0.55; }],
    [1.4, () => say({ action: 'centreClutch', level: 0.6 })],
    // Ice under the left wheels, up a hill on a chassis that takes one: the limited slip, the EDL, the coupling and the traction control all work.
    [1.8, () => say({ action: 'road', gradeRad: Radians(spec.chassis.kind === 'road' ? 0 : 0.02), surfaceMu: [0.1, 1, 0.1, 1] })],
    [2.6, () => say({ action: 'road', gradeRad: Radians(0), surfaceMu: [1, 1, 1, 1] })],
    [2.8, () => { say({ action: 'centreLock', locked: true }); say({ action: 'axleDog', engaged: true }); say({ action: 'driveMode', mode: last }); }],
    [3.0, () => { say({ action: 'revMatch', on: true }); say({ action: 'gear', gear: '2' }); sim.pedal = 1; }],
    [4.6, () => { say({ action: 'sideSplit', split: { share: 0.5, outer: 0.7, hold: true } }); say({ action: 'gear', gear: '3' }); }],
    [5.4, () => { say({ action: 'dctAuto', on: true }); say({ action: 'centreLock', locked: false }); }],
    [6.2, () => { sim.pedal = 0; say({ action: 'brake', value: 0.8 }); say({ action: 'wheelBrake', wheel: 2, value: 0.4 }); }],
    [6.9, () => { say({ action: 'gear', gear: '2' }); say({ action: 'brake', value: 0.2 }); }],
    [7.5, () => { say({ action: 'autoClutch', on: false }); say({ action: 'clutch', pedal: 0.7 }); say({ action: 'brakesCold', on: true }); say({ action: 'esp', on: false }); say({ action: 'teeth', spur: true }); say({ action: 'dctAuto', on: false }); say({ action: 'brakeControl', edl: true, vectoring: false }); say({ action: 'road', gradeRad: Radians(spec.chassis.kind === 'road' ? 0 : 0.01), surfaceMu: [0.7, 0.8, 0.6, 0.9] }); }],
    [9.0, () => { say({ action: 'sideSplit', split: null }); say({ action: 'dctAuto', on: true }); say({ action: 'clutch', pedal: 0 }); say({ action: 'autoClutch', on: true }); say({ action: 'brake', value: 0 }); sim.pedal = 0.8; say({ action: 'wheelBrake', wheel: 2, value: 0 }); }],
    [10.0, () => { sim.pedal = 0; say({ action: 'brake', value: 1 }); say({ action: 'amt', on: false }); say({ action: 'road', gradeRad: Radians(0), surfaceMu: [1, 1, 1, 1] }); }],
    [11.0, () => { say({ action: 'gear', gear: 'N' }); say({ action: 'range', range: 'high' }); }],
    [12.0, () => { say({ action: 'brake', value: 0 }); say({ action: 'gear', gear: 'R' }); sim.pedal = 0.3; }],
    [13.0, () => { say({ action: 'brakesCold', on: false }); say({ action: 'esp', on: true }); }],
  ];
}

/** On the lap the driver drives; the visitor lays hands on it now and then. */
function lapActs({ sim, load }: LoadRig): Act[] {
  return [
    [0.2, () => load.command({ kind: 'vehicle', action: 'tyreHeat', on: true, air: Celsius(20), road: Celsius(30) })],
    [6.0, () => load.command({ kind: 'vehicle', action: 'pace', value: 0.9 })],
    [7.0, () => load.command({ kind: 'vehicle', action: 'gear', gear: '3' })],
    [8.0, () => { sim.pedal = 0.4; load.command({ kind: 'vehicle', action: 'brake', value: 0.2 }); load.command({ kind: 'vehicle', action: 'esp', on: false }); }],
    [9.5, () => { load.command({ kind: 'vehicle', action: 'esp', on: true }); sim.pedal = 0; load.command({ kind: 'vehicle', action: 'brake', value: 0 }); load.command({ kind: 'vehicle', action: 'lapGears', driver: true }); }],
  ];
}

function automaticActs({ sim, load }: LoadRig): Act[] {
  return [
    [0.3, () => { load.command({ kind: 'automatic', action: 'select', selector: 'D' }); sim.pedal = 0.5; }],
    [3.0, () => { sim.pedal = 1; load.command({ kind: 'automatic', action: 'cap', on: false }); }],
    [5.0, () => load.command({ kind: 'automatic', action: 'road', gradeRad: Radians(0.05), surfaceMu: [1, 1, 0.2, 0.2] })],
    [6.0, () => { load.command({ kind: 'automatic', action: 'traction', on: false }); load.command({ kind: 'automatic', action: 'road', gradeRad: Radians(0.05), surfaceMu: [1, 1, 1, 1] }); }],
    [7.0, () => load.command({ kind: 'automatic', action: 'tap', direction: 1 })],
    [8.0, () => { sim.pedal = 0; load.command({ kind: 'automatic', action: 'brake', value: 0.6 }); }],
    [10.0, () => load.command({ kind: 'automatic', action: 'tap', direction: -1 })],
    [11.0, () => { load.command({ kind: 'automatic', action: 'brake', value: 1 }); load.command({ kind: 'automatic', action: 'select', selector: 'D' }); }],
    [13.0, () => { load.command({ kind: 'automatic', action: 'brake', value: 0 }); load.command({ kind: 'automatic', action: 'road', gradeRad: Radians(0.15), surfaceMu: [1, 1, 1, 1] }); }],
  ];
}

function cvtActs({ sim, load }: LoadRig): Act[] {
  return [
    [0.3, () => { load.command({ kind: 'cvt', action: 'drive', on: true }); sim.pedal = 0.4; }],
    [3.0, () => { load.command({ kind: 'cvt', action: 'mode', mode: 'steps' }); sim.pedal = 0.9; }],
    [6.0, () => { load.command({ kind: 'cvt', action: 'mode', mode: 'sport' }); load.command({ kind: 'cvt', action: 'road', gradeRad: Radians(0.04), surfaceMu: [1, 0.3, 1, 1] }); }],
    [8.0, () => { sim.pedal = 0; load.command({ kind: 'cvt', action: 'brake', value: 0.5 }); }],
    [8.4, () => load.command({ kind: 'cvt', action: 'drive', on: false })],
    [11.0, () => { load.command({ kind: 'cvt', action: 'drive', on: true }); load.command({ kind: 'cvt', action: 'mode', mode: 'eco' }); load.command({ kind: 'cvt', action: 'brake', value: 0 }); sim.pedal = 0.3; }],
  ];
}

function hybridActs({ load }: LoadRig): Act[] {
  return [
    [0.3, () => load.command({ kind: 'hybrid', action: 'pedal', value: 0.3 })],
    [3.0, () => load.command({ kind: 'hybrid', action: 'pedal', value: 1 })],
    [6.0, () => load.command({ kind: 'hybrid', action: 'hold', rpm: CrankRpm(2500), share: 0.5 })],
    [8.0, () => { load.command({ kind: 'hybrid', action: 'cap', on: false }); load.command({ kind: 'hybrid', action: 'brake', value: 0.1 }); load.command({ kind: 'hybrid', action: 'road', gradeRad: Radians(0.05), surfaceMu: [1, 1, 1, 1] }); }],
    [9.0, () => { load.command({ kind: 'hybrid', action: 'hold', rpm: null }); load.command({ kind: 'hybrid', action: 'pedal', value: 0 }); load.command({ kind: 'hybrid', action: 'brake', value: 0.4 }); }],
    [13.0, () => { load.command({ kind: 'hybrid', action: 'brake', value: 0 }); load.command({ kind: 'hybrid', action: 'pedal', value: 0.2 }); }],
  ];
}

function bikeActs({ sim }: LoadRig, bike: BikeLoad): Act[] {
  const tap = (d: 1 | -1) => (): void => void bike.control.shift(d, bike.solver);
  return [
    [0.3, tap(-1)],
    [0.6, () => { sim.pedal = 1; }],
    [3.0, tap(1)],
    [5.0, tap(1)],
    [7.0, tap(1)],
    [8.0, () => { sim.pedal = 0.7; bike.control.brake = 0.1; bike.gradeRad = Radians(0.03); }],
    [10.0, () => { sim.pedal = 0; bike.control.brake = 0.5; }],
    [11.0, tap(-1)],
    [12.0, tap(-1)],
  ];
}

const dynoActs = ({ sim, load }: LoadRig): Act[] => [
  [0.5, () => load.command({ kind: 'dyno', action: 'hold', rpm: CrankRpm(3000), throttle: 0.8, keep: true })],
  [4.0, () => load.command({ kind: 'dyno', action: 'sweep', fromRpm: CrankRpm(2000), toRpm: CrankRpm(5500), rate: RpmPerS(700), throttle: 1 })],
  [13.0, () => { load.command({ kind: 'dyno', action: 'free', pedal: 0.3 }); sim.pedal = 0.3; }],
];

const lapTraceActs = ({ load }: LoadRig): Act[] => [
  [0.5, () => load.command({ kind: 'lap-trace', action: 'follow', rpm: CrankRpm(3000), rate: RpmPerS(500), throttle: 0.6 })],
  [2.0, () => load.command({ kind: 'lap-trace', action: 'follow', rpm: CrankRpm(5000), rate: RpmPerS(200), throttle: 1 })],
  [4.0, () => load.command({ kind: 'lap-trace', action: 'follow', rpm: CrankRpm(3500), rate: RpmPerS(-800), throttle: 0 })],
  [8.0, () => load.command({ kind: 'lap-trace', action: 'off' })],
];

/** The kind's own program. */
function actsOf(id: string, rig: LoadRig): Act[] {
  const { load } = rig;
  if (load instanceof VehicleLoad) return id.startsWith('lap/') ? lapActs(rig) : vehicleActs(rig, load, id.startsWith('launch/'));
  if (load instanceof AutomaticLoad) return automaticActs(rig);
  if (load instanceof CvtLoad) return cvtActs(rig);
  if (load instanceof HybridLoad) return hybridActs(rig);
  if (load instanceof BikeLoad) return bikeActs(rig, load);
  return id.startsWith('dyno/') ? dynoActs(rig) : lapTraceActs(rig);
}

/** The program of a case, run in as many parts as the caller likes. */
export class LoadProgram {
  readonly rig: LoadRig;
  readonly dt: number;
  steps = 0;
  private readonly acts: Act[];
  private next = 0;

  constructor(id: string, rig: LoadRig, dt = PROGRAM_DT) {
    this.rig = rig;
    this.dt = Math.min(dt, rig.load.maxStepS?.() ?? dt);
    this.acts = actsOf(id, rig);
  }

  /** Goes on from the step another program stands at: what is due before it is not done again. */
  joinAt({ steps }: LoadProgram): this {
    this.steps = steps;
    while (this.next < this.acts.length && this.acts[this.next]![0] <= (steps - 1) * this.dt) this.next++;
    return this;
  }

  get time(): number {
    return this.steps * this.dt;
  }

  run(seconds: number, each?: () => void): void {
    for (const end = this.steps + Math.round(seconds / this.dt); this.steps < end; this.steps++) {
      for (; this.next < this.acts.length && this.acts[this.next]![0] <= this.time; this.next++) this.acts[this.next]![1]();
      this.rig.sim.step(Seconds(this.dt));
      each?.();
    }
  }
}
