// The motorcycle on the road with its real engine (stage K17a): EngineSim on a LoadedCrank drives BikeLoad, as the
// CVT's runs do (cvt-runs.ts). The page steps a rig in real time from the rider's keys; the flat-shift run below is
// the same rig with a scripted rider (full throttle, a tap up at the shift point), recorded for the tests, the scripts
// and the page's demonstration. No DOM.

import { synthConfig } from '../audio/synth-config.ts';
import { buildEngine } from '../engine/kinematics.ts';
import { LoadedCrank } from '../engine/loaded-crank.ts';
import { EngineSim } from '../engine/sim.ts';
import type { EngineSpec } from '../engine/spec.ts';
import { peakPower, type EngineTorqueMap } from '../engine/torque-map.ts';
import { CrankRpm, KilogramSquareMetres, KmPerH, type Metres, Seconds } from '../shared/units.ts';
import { coeffsFromDrag } from '../vehicle/road-load.ts';
import { BikeLoad, type BikeLoadSpec, type BikeReadings, type DogKnock } from '../vehicle/bike-load.ts';
import { BIKE_CRANK_SLOT, bikeCore, bikeStep, chainRatio, CUSH, drivingMassKg, inchTyreRadiusM, REAR_SLOT, type BikeRecord } from './bike.ts';
import { CLUTCH, DAMPER, elementIndex, memberIndex } from './core.ts';
import type { SequentialSpec } from './control/sequential.ts';
import { dogId, primaryRatio, type SequentialDesc } from './layouts/sequential.ts';
import { buildGearbox, type Gearbox } from './topology.ts';
import type { GearboxSpec } from './spec.ts';

const RPM = 30 / Math.PI;

/** What the bike's rig needs, found by the data lookup (src/data/bike-drive.ts). */
export interface BikeRecords {
  bike: BikeRecord;
  desc: SequentialDesc;
  spec: GearboxSpec;
  engine: EngineSpec;
  map: EngineTorqueMap;
}

export interface BikeDrive extends BikeRecords {
  box: Gearbox;
  /** Rear tyre's rolling radius, m. */
  radiusM: Metres;
}

export function bikeDriveOf(records: BikeRecords): BikeDrive {
  if (records.spec.kind !== 'sequential') throw new Error(`${records.spec.id}: not a sequential box`);
  return { ...records, box: buildGearbox(records.spec), radiusM: inchTyreRadiusM(records.bike.tyres.rear) };
}

/** The control's plain data for this bike on this core. */
export function sequentialSpec(bd: BikeDrive, core: BikeLoadSpec['drivetrain']): SequentialSpec {
  const ratioOf = (name: string): number => Math.abs(bd.box.states.find((s) => s.name === name)?.ratio ?? 0);
  return {
    kind: 'sequential',
    clutch: elementIndex(core, CLUTCH),
    input: memberIndex(core, bd.spec.input),
    output: memberIndex(core, bd.spec.output),
    primary: primaryRatio(bd.desc),
    detents: bd.desc.drum.map((name) => ({ name, dog: name === 'N' ? -1 : elementIndex(core, dogId(Number(name))), ratio: name === 'N' ? 0 : ratioOf(name) })),
    start: bd.desc.drum.indexOf('N'),
    idleRpm: bd.map.idleRpm,
    limitRpm: bd.map.limitRpm,
  };
}

/** The bike standing in neutral, as plain data for BikeLoad. */
export function bikeLoadSpec(bd: BikeDrive): BikeLoadSpec {
  const core = bikeCore(bd.box, bd.desc, bd.bike, bd.map.inertia);
  const { bike } = bd;
  const rFront = inchTyreRadiusM(bike.tyres.front);
  return {
    kind: 'bike',
    drivetrain: core,
    damper: core.springs.ids.indexOf(DAMPER),
    cush: core.springs.ids.indexOf(CUSH),
    crankSlot: BIKE_CRANK_SLOT,
    wheelSlot: REAR_SLOT,
    control: sequentialSpec(bd, core),
    radiusM: bd.radiusM,
    wheelsInertia: KilogramSquareMetres(bike.wheelInertia.rear + bike.wheelInertia.front * (bd.radiusM / rFront) ** 2),
    roadLoad: coeffsFromDrag(drivingMassKg(bike), bike.cdA, bike.crr),
    brakeNm: bike.brakeNm,
    maxStepS: bikeStep(bd.box, bd.desc, bike, bd.map.inertia),
  };
}

export interface BikeRig {
  bd: BikeDrive;
  sim: EngineSim;
  crank: LoadedCrank<BikeReadings>;
  load: BikeLoad;
  dt: Seconds;
}

/** The bike in neutral with the engine running at idle. */
export function bikeRig(bd: BikeDrive): BikeRig {
  const spec = bikeLoadSpec(bd);
  const load = new BikeLoad(spec);
  const sim = new EngineSim(synthConfig(buildEngine(bd.engine)).sim);
  const crank = new LoadedCrank<BikeReadings>(bd.map, load);
  sim.attach(crank);
  sim.startImmediately();
  return { bd, sim, crank, load, dt: spec.maxStepS };
}

/** One recorded instant. */
export interface BikeSample {
  t: Seconds;
  kmh: KmPerH;
  rpm: CrankRpm;
  /** The gear that holds ('N' while none does), the drum's position in detents and whether the ignition is cut. */
  gear: string;
  drum: number;
  cut: boolean;
  clutch: number;
}

/** The rpm the scripted rider taps up at: just short of the limiter [our choice for the run]. @source gearboxes/bike-run */
export const shiftRpmFor = (map: EngineTorqueMap): CrankRpm => CrankRpm(Math.min(map.limitRpm - 250, peakPower(map).rpm + 600));

/** An upshift's record takes the engine speed this long after the tap, s: the spring has passed the impact on by then. @source gearboxes/bike-run */
const SETTLE_S = 0.15;

export interface FlatShiftRun {
  samples: BikeSample[];
  knocks: DogKnock[];
  /** Each upshift: when it began, the gears, how long the ignition was cut, s, and the revs before and SETTLE_S after. */
  shifts: Array<{ t: Seconds; from: string; to: string; cutS: Seconds; rpmBefore: CrankRpm; rpmAfter: CrankRpm }>;
  /** From the tap into first, s. */
  zeroTo60S: Seconds | null;
}

/**
 * From neutral at idle: first gear, a floored throttle, and a tap up at `shiftRpm` in every gear to the top, each a
 * flat shift on the ignition cut. One sample every `every` seconds.
 * @source gearboxes/bike-run
 */
export function flatShiftRun(bd: BikeDrive, seconds = 30, every = 0.01, shiftRpm = shiftRpmFor(bd.map)): FlatShiftRun {
  const r = bikeRig(bd);
  const { sim, load, dt } = r;
  const c = load.control;
  const s = load.solver;
  const out: FlatShiftRun = { samples: [], knocks: load.knocks, shifts: [], zeroTo60S: null };
  // Settle at idle, then first gear with the clutch in.
  let t = 0;
  for (; t < 0.3; t += dt) sim.step(dt);
  c.shift(-1, s);
  const t0 = t;
  let next = 0;
  let cutS = 0;
  let open: FlatShiftRun['shifts'][number] | null = null;
  const top = bd.desc.drum[bd.desc.drum.length - 1]!;
  const end = t + seconds;
  for (; t < end; t += dt) {
    sim.pedal = c.busy && c.name === 'N' ? 0 : 1;
    if (!c.busy && c.phase === 'ready' && c.name !== 'N' && c.name !== top && sim.rpm >= shiftRpm) {
      open = { t: Seconds(t), from: c.name, to: '', cutS: Seconds(0), rpmBefore: sim.rpm, rpmAfter: CrankRpm(0) };
      cutS = 0;
      c.shift(1, s);
    }
    sim.step(dt);
    if (c.cut) cutS += dt;
    // The record closes once the cut is over and the engine has settled on the new gear.
    if (open && !c.busy && !c.cut && t - open.t >= SETTLE_S) {
      open.to = c.name;
      open.cutS = Seconds(cutS);
      open.rpmAfter = sim.rpm;
      out.shifts.push(open);
      open = null;
    }
    const kmh = load.speed * 3.6;
    if (out.zeroTo60S === null && kmh >= 60) out.zeroTo60S = Seconds(t - t0);
    if (t >= next - 1e-9) {
      out.samples.push({ t: Seconds(t), kmh: KmPerH(kmh), rpm: sim.rpm, gear: c.gearIn(s), drum: c.drum, cut: c.cut, clutch: c.clamp });
      next += every;
    }
  }
  return out;
}

/** Road speed at an engine speed in a gear, km/h. */
export const kmhAt = (bd: BikeDrive, rpm: CrankRpm, gearRatio: number): KmPerH =>
  KmPerH(((rpm / RPM) * bd.radiusM * 3.6) / (primaryRatio(bd.desc) * Math.abs(gearRatio) * chainRatio(bd.bike)));
