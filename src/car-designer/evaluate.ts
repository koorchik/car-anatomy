// What the car builder works out for a build (whole-car plan, "what is computed and by what"). Every figure comes from
// the model of the section that owns it; this module only puts the units into the donor and hands each model the car
// it now sits in:
//
// - mass and weight split: the donor's mass less its engine and gearbox plus the new ones, each weighed by its
//   designer's model (the engine designer's estimate for both engines, the gearbox designer's for both gearboxes), so a
//   difference of masses comes from one model; the change sits where the unit sits (the engine at its box's centre, the
//   gearbox at the end of the donor engine's crank);
// - a drive of the drivetrain designer (stage V9c) adds what that designer weighs its parts at, over the axle or between
//   the axles where each stands, and moves the height of the centre of mass by as much as the visitor moved it there;
// - brakes of the brake designer (stage B8d) add what its model weighs their discs and drums at, over each axle and under its springs, and give
//   the pedal, the heat and the split (brakes.ts); the stopping distance stays the chassis's;
// - centre of mass height: the donor's plus the engine's shift. The engine keeps its lowest point where the donor's
//   engine had it, but never sits higher than the donor's crank, so a shallower (dry) pan lowers it;
// - 0–100, 0–400 m, v_max and its gear: the gearbox designer's quasi-static model (evaluateGearbox) with this engine's
//   torque and this car's mass, tyres and road load; 80–120 km/h in fifth (or top) and first-gear wheelspin from its
//   traction curves and its tyres' grip (drivenGripN);
// - lap time: the canonical lap (lap.ts);
// - braking, skidpad, understeer, ride: the suspension designer's quick estimates (evaluateChassis) of the donor's
//   chassis, or the chosen one, under this car's mass; the springs stay those of the car the chassis came from;
// - does the engine fit: engineEnvelope against the donor's bay;
// - cruise fuel at 90 and 120 km/h: the engine model on the road load's power in top gear;
// - oil on the lap and the engine's wear: oilAndWear (slow: the page runs it after a pause).
//
// A build that drives both axles, or another one than its donor's, goes to the gearbox model on its driveline
// (driveline.ts): the grip of every tyre that pulls under the split of the centre, and the masses, losses and shifts of the
// core awd-runs.ts steps, so the WRX STI as made shows the time of that run (tests/vehicle-consistency). What a new
// drive weighs, and where, is the drivetrain designer's own estimate (layout-mass.ts), so both designers change a car alike.
//
// evaluateSteps yields between the heavy parts so that a page or the "what this changes" pass can spread a build over
// frames (sensitivity.ts); evaluateBuild runs it through. The input goes through resolveBuild first.

import { factoryBrakes } from '../brake-designer/defaults.ts';
import { donorOf } from '../brake-designer/donor.ts';
import type { BrakePerformance } from '../brake-designer/evaluate.ts';
import { engineById, engineFacts } from '../data/engines.ts';
import { lapAwdDrive, lapCarDrive } from '../data/car-drive.ts';
import { gearboxById } from '../data/gearboxes.ts';
import type { Design, PublishedFigures } from '../designer/design.ts';
import { FUELS } from '../designer/fuels.ts';
import { evaluate, Model, type Performance, type RpmPoint } from '../designer/physics.ts';
import { designFromSpec } from '../designer/from-spec.ts';
import { assessReliability, wearNow, type Reliability } from '../designer/reliability.ts';
import { designToSpec, factoryInputs } from '../designer/to-spec.ts';
import { torqueMapFor } from '../designer/torque-map.ts';
import { CLUTCH_RESERVE } from '../drivetrain/elements.ts';
import { engineEnvelope, type Box3 } from '../engine/envelope.ts';
import { buildEngine, type Engine } from '../engine/kinematics.ts';
import type { EngineSpec } from '../engine/spec.ts';
import { peakTorque } from '../engine/torque-map.ts';
import { systemsOf, type SystemsSpec } from '../engine/systems-spec.ts';
import { paramRange, resolveGearboxDesign } from '../gearbox-designer/constraints.ts';
import { DEFAULT_GEARBOX_DESIGN, type GearboxDesign, type GearboxType } from '../gearbox-designer/design.ts';
import { drivenGripN, evaluateGearbox, modelVehicle, type GearboxPerformance } from '../gearbox-designer/evaluate.ts';
import { lineModel, type DesignLine } from '../gearbox-designer/line.ts';
import { mainAxle } from '../gearbox-designer/line-car.ts';
import { gearboxMass } from '../gearbox-designer/mass.ts';
import { withGearboxType } from '../gearbox-designer/presets.ts';
import { assessGearbox, type GearboxReliability, type GearboxVerdictId } from '../gearbox-designer/reliability.ts';
import { designBuild } from '../gearbox-designer/to-spec.ts';
import { clampToHold, clutchHoldNm, designDiff, designVehicle, type DesignEngine, type DesignVehicle } from '../gearbox-designer/vehicle.ts';
import type { LaneCar } from '../drive-layout/k2-lanes.ts';
import { DRIVELINE, oilRunner } from '../lubrication/scenario.ts';
import { lapTorqueCurve } from '../designer/lap-torque.ts';
import type { LubeSummary } from '../lubrication/run.ts';
import { CrankRpm, G, Kilograms, KMH_PER_MPS, Litres, Metres, MetresPerS, Newtons, NewtonSecondsPerMetre, Radians, RPM_PER_RAD_S } from '../shared/units.ts';
import { catalogueChassis, catalogueEntry } from '../suspension-designer/catalogue.ts';
import type { ChassisDesign } from '../suspension-designer/design.ts';
import { evaluateChassis, type ChassisPerformance } from '../suspension/evaluate-chassis.ts';
import type { ChassisSpec } from '../suspension/spec.ts';
import { cgHeightM, drivingMassKg, vehicleSpec, type CarRecord, type Vec3 } from '../vehicle/car.ts';
import { AIR_DENSITY } from '../vehicle/constants.ts';
import { CANONICAL_LAP_LEVEL, type LapLevel, type LapTrace } from '../vehicle/lap.ts';
import { engineToCar } from '../vehicle/packaging.ts';
import { topSpeed } from '../vehicle/powertrain.ts';
import { roadLoadCoeffs, roadLoadN, type RoadLoadCoeffs } from '../vehicle/road-load.ts';
import type { TyreId, VehicleSpec } from '../vehicle/vehicle.ts';
import { brakeDonor, brakesChange, brakesOfBuild, brakeSteps, carryingBrakes } from './brakes.ts';
import { donorById, FRONT_SHARE, isFactory, type BuildTyre, type CarBuild, type IdealGearbox } from './build.ts';
import { chassisInCar } from './chassis-in-car.ts';
import { factoryDesign as ownDriveline } from '../drive-layout/designer/constraints.ts';
import { axleBringsDiff, buildLine, drivelineChange, drivenFrontShare, onAxles } from './driveline.ts';
import { buildLap, buildLapPowertrain, type LapBox } from './lap.ts';
import { gearboxCopy } from './own.ts';
import { donorGearboxType, resolveBuildWithNotes, type ResolveNote } from './resolve.ts';
import { tyreRecord, tyresOf } from './tyres.ts';
import type { EngineId } from '../data/ids.ts';

/** Steps of the 80–120 km/h integration. @source vehicle/elasticity */
const ELASTIC_STEPS = 40;

// ---------------------------------------------------------------------------------------------------------------------
// Caches. A build changes one unit at a time, so the others keep their models.

/** @source vehicle/numerics */
const CACHE = 48;
function remember<T>(cache: Map<string, T>, key: string, make: () => T): T {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const made = make();
  if (cache.size >= CACHE) cache.delete(cache.keys().next().value!);
  cache.set(key, made);
  return made;
}
const perfs = new Map<string, Performance>();
const reliabilities = new Map<string, Reliability>();
const gearboxes = new Map<string, GearboxPerformance>();
const chassisSpecs = new Map<string, ChassisSpec | null>();
const chassisPerfs = new Map<string, ChassisPerformance | null>();
const masses = new Map<string, number>();
const brakePerfs = new Map<string, BrakePerformance>();

/** The same of a part worked out in portions. */
function* rememberSteps<T>(cache: Map<string, T>, key: string, make: () => Generator<void, T>): Generator<void, T> {
  const made = cache.get(key) ?? (yield* make());
  return remember(cache, key, () => made);
}

/** The engine designer's model of a design, run once per design. */
export const enginePerf = (d: Design): Performance => remember(perfs, JSON.stringify(d), () => evaluate(d));
const engineReliability = (d: Design): Reliability => remember(reliabilities, JSON.stringify(d), () => assessReliability(d, enginePerf(d)));
const gearboxMassKg = (d: GearboxDesign): number => remember(masses, JSON.stringify(d), () => gearboxMass(d, designBuild(d).spec).totalKg);

// ---------------------------------------------------------------------------------------------------------------------
// The units of a build.

/** The engine of a build with everything the models read of it. */
export interface BuildEngineParts {
  /** The catalogue id, or null for a design of the engine designer. */
  catalogueId: EngineId | null;
  name: string;
  /** With the build's sump and oil. */
  design: Design;
  spec: EngineSpec;
  engine: Engine;
  systems: SystemsSpec;
  /** The published power the lap's curve is brought to (lapTorqueCurve), as the oil page does. */
  published: PublishedFigures | null;
}

/** The engine's design with the build's sump and oil. */
function engineDesign(build: CarBuild): Design {
  const own = 'catalogue' in build.engine ? designFromSpec(engineById(build.engine.catalogue)!) : build.engine.design;
  const lube = build.lubrication;
  return lube ? { ...own, sump: lube.sump, oilL: Litres(lube.oilL) } : own;
}

export function engineParts(build: CarBuild, design: Design, perf: Performance): BuildEngineParts {
  const lube = build.lubrication;
  if ('catalogue' in build.engine) {
    const id = build.engine.catalogue;
    const base = engineById(id)!;
    const spec = lube ? { ...base, systems: { ...systemsOf(base), sump: lube.sump, oilL: Litres(lube.oilL) } } : base;
    return { catalogueId: id, name: base.example, design, spec, engine: buildEngine(spec), systems: systemsOf(spec), published: engineFacts(id) ?? null };
  }
  const spec = designToSpec(design, design.factory ? factoryInputs(design) : perf);
  return { catalogueId: null, name: design.name, design, spec, engine: buildEngine(spec), systems: systemsOf(spec), published: design.factory?.published ?? null };
}

/** The donor's own engine. */
function donorEngine(car: CarRecord): { design: Design; engine: Engine; box: Box3 } {
  const spec = engineById(car.engine)!;
  const engine = buildEngine(spec);
  return { design: designFromSpec(spec), engine, box: engineEnvelope(engine) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Placing the engine.

/** @source vehicle/numerics */
const corners = (box: Box3): Vec3[] =>
  [0, 1, 2, 3, 4, 5, 6, 7].map((i): Vec3 => [(i & 1 ? box.max : box.min)[0], (i & 2 ? box.max : box.min)[1], (i & 4 ? box.max : box.min)[2]]);

function inCar(car: CarRecord, box: Box3, at: Vec3): Box3 {
  const pts = corners(box).map((p): Vec3 => {
    const q = engineToCar(car.mount, p);
    return [q[0] + at[0], q[1] + at[1], q[2] + at[2]];
  });
  const lo = (k: number): number => Math.min(...pts.map((p) => p[k]!));
  const hi = (k: number): number => Math.max(...pts.map((p) => p[k]!));
  return { min: [lo(0), lo(1), lo(2)], max: [hi(0), hi(1), hi(2)] };
}

const centre = (b: Box3): Vec3 => [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];

export interface EngineFit {
  /** The engine's box in the car, front-axle frame, metres. */
  box: Box3;
  bay: Box3;
  /** How far the engine sticks out of the bay on each side, mm; 0 where it is inside. */
  overMm: { front: number; rear: number; left: number; right: number; top: number; bottom: number };
  /** The engine's lowest point over the road against the donor's ground clearance, mm (negative: below it). */
  clearanceMm: number;
  fits: boolean;
  /** How much lower the crank sits than in the donor, mm: a shallower pan lets it down. */
  crankDropMm: number;
}

function fitOf(car: CarRecord, box: Box3, donorBox: Box3): EngineFit {
  const pack = car.packaging!;
  // The engine keeps its lowest point where the donor's engine had it, but never sits higher than the donor's crank.
  const drop = Math.max(0, -donorBox.min[1] - -box.min[1]);
  const at: Vec3 = [pack.crankFront[0], pack.crankFront[1], pack.crankFront[2] - drop];
  const placed = inCar(car, box, at);
  const bay = pack.bay;
  const mm = (v: number): number => Math.max(0, Math.round(v * 1000));
  const overMm = {
    front: mm(placed.max[0] - bay.max[0]),
    rear: mm(bay.min[0] - placed.min[0]),
    left: mm(placed.max[1] - bay.max[1]),
    right: mm(bay.min[1] - placed.min[1]),
    top: mm(placed.max[2] - bay.max[2]),
    bottom: mm(bay.min[2] - placed.min[2]),
  };
  const clearanceMm = Math.round((placed.min[2] - car.dimensions!.groundClearanceM) * 1000);
  return { box: placed, bay, overMm, clearanceMm, fits: Object.values(overMm).every((v) => v === 0), crankDropMm: Math.round(drop * 1000) };
}

// ---------------------------------------------------------------------------------------------------------------------
// The gearbox.

/** The donor's own gearbox as a design, or null when the gearbox section has none for it. */
export const donorGearbox = (car: CarRecord): GearboxDesign | null => (car.gearbox && gearboxById(car.gearbox)?.car ? gearboxCopy(car.gearbox) : null);

/**
 * An ideal box as a gearbox design with top gear at `overallTop` (engine speed per wheel speed): the gear count and
 * spread in a geometric ladder, teeth picked by the designer.
 * @source vehicle/ideal-top-gear
 */
function idealDesign(car: CarRecord, donorType: GearboxType, ideal: IdealGearbox, overallTop: number): GearboxDesign {
  // The stand-in box takes any gear count from three to ten (IDEAL_GEARS), which a dual-clutch box does not (six to
  // eight): behind a dual-clutch donor's engine it is a transaxle, the other box with its final drive inside.
  const type: GearboxType = donorType === 'dct' ? 'transaxle' : donorType;
  const own = donorGearbox(car);
  const base = own ? (own.type === type ? own : withGearboxType(own, type)) : { ...DEFAULT_GEARBOX_DESIGN, type };
  let finalDrive = base.finalDrive;
  let topRatio = overallTop / finalDrive;
  // Keep the top gear where boxes have it, and where first gear stays within the designer's range at this spread; the
  // final drive takes the rest.
  const first = paramRange(base, 'firstRatio');
  const highest = Math.min(1.2, first.max / ideal.spread);
  const lowest = Math.max(0.6, first.min / ideal.spread);
  if (topRatio < lowest || topRatio > highest) {
    topRatio = Math.min(highest, Math.max(lowest, topRatio));
    finalDrive = overallTop / topRatio;
  }
  const n = ideal.gears;
  return resolveGearboxDesign({
    ...base,
    name: '',
    type,
    gears: n,
    topRatio,
    firstRatio: topRatio * ideal.spread,
    progression: 0,
    directGear: 0,
    ratios: Array(n).fill(null),
    pairs: Array(n).fill(null),
    cones: Array(n).fill(1),
    mainPair: null,
    reverse: null,
    finalPair: null,
    finalDrive,
    factory: null,
  });
}

/**
 * How much longer an ideal box's top gear should be than in `perf` so that v_max falls at the engine's peak power, the
 * longest that still gains speed: the gearbox model's wheel power in top gear, moved along the speed axis (the same
 * power at the same engine speed), against the road load. Null when the curve says nothing.
 * @source vehicle/ideal-top-gear
 */
function peakPowerStretch(perf: GearboxPerformance, rl: RoadLoadCoeffs): number | null {
  const tr = perf.traction;
  const top = tr.gears[tr.gears.length - 1];
  if (!top) return null;
  let best = -1;
  let at = -1;
  top.forEach((f, i) => {
    const p = f === null ? -1 : f * (tr.kmh[i]! / KMH_PER_MPS);
    if (p > best) {
      best = p;
      at = i;
    }
  });
  if (best <= 0) return null;
  // The peak between its samples: a parabola through the three round it.
  let v = tr.kmh[at]! / KMH_PER_MPS;
  const prev = top[at - 1];
  const next = top[at + 1];
  if (prev !== null && prev !== undefined && next !== null && next !== undefined) {
    const p0 = prev * (tr.kmh[at - 1]! / KMH_PER_MPS);
    const p2 = next * (tr.kmh[at + 1]! / KMH_PER_MPS);
    const curve = p0 - 2 * best + p2;
    if (curve < 0) {
      const shift = Math.max(-1, Math.min(1, (0.5 * (p0 - p2)) / curve));
      v += (shift * (tr.kmh[at + 1]! - tr.kmh[at]!)) / KMH_PER_MPS;
      best -= 0.25 * (p0 - p2) * shift;
    }
  }
  // The speed where the peak power meets the road load.
  let lo = 1;
  let hi = 200;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (roadLoadN(rl, MetresPerS(mid), Radians(0)) * mid < best) lo = mid;
    else hi = mid;
  }
  return lo / v;
}

/**
 * The build's road load: the donor's (its C_dA kept), the rolling part scaled to the build's mass, the way the
 * suspension designer scales a design's (to-spec.ts) and the gearbox designer's C_rr does, so all three models see
 * one road load. The donor's own when the mass did not change.
 */
export function buildRoadLoad(donor: CarRecord, car: CarRecord): RoadLoadCoeffs {
  const own = roadLoadCoeffs(donor);
  const m = drivingMassKg(car);
  const k = m / drivingMassKg(donor);
  return k === 1 ? own : { ...own, a: Newtons(own.a * k), b: NewtonSecondsPerMetre(own.b * k), massKg: m };
}

/**
 * The gearbox design in this build's car: its mass, weight split, tyres, road load, final drive and differential. `drive`
 * is how the box is laid out, the donor's way, whatever axles the build puts it on; the differential of a car with a
 * driveline of its own sits in the axle, so another car's box does not bring one.
 */
function rebaseGearbox(g: GearboxDesign, donor: CarRecord, car: CarRecord, rl: RoadLoadCoeffs, build: CarBuild, engineId: EngineId, tyre: { id: TyreId; size: string }, line: DesignLine | null): GearboxDesign {
  const m = drivingMassKg(car);
  const patch: Partial<GearboxDesign> = {
    car: car.id,
    engine: engineId,
    massKg: m,
    drive: donor.drive === 'fwd' ? 'fwd' : 'rwd',
    frontShare: car.body.frontShare,
    tyreSize: tyre.size,
    tyre: tyre.id,
    cdA: (2 * rl.c) / AIR_DENSITY,
    crr: rl.a / (m * G),
  };
  if (build.finalDrive !== null) Object.assign(patch, { finalDrive: build.finalDrive, finalPair: null });
  if (line && axleBringsDiff(build)) {
    const { device } = line.driveline[mainAxle(line.driveline)]!;
    if (device.kind !== 'twin-clutch' && device.kind !== 'superposition') Object.assign(patch, designDiff(device));
  }
  if (build.differential !== null) patch.diff = build.differential;
  const changed = (Object.keys(patch) as Array<keyof GearboxDesign>).some((k) => JSON.stringify(patch[k]) !== JSON.stringify(g[k]));
  return changed ? resolveGearboxDesign({ ...g, ...patch }) : g;
}

/** 80–120 km/h at full load in one gear, s, from the gearbox model's traction curve, no more than the driven tyres
 *  pull (drivenGripN); null if the gear cannot. The engine's force has to spin up everything that turns with the wheels
 *  too, as in the standing start; the tyres' own only moves the car. @source vehicle/elasticity */
function elasticity(perf: GearboxPerformance, v: DesignVehicle, gear: number, massKg: number): number | null {
  const tr = perf.traction;
  const forces = tr.gears[gear - 1];
  if (!forces) return null;
  const { movedKg } = perf.gears[gear - 1]!;
  const at = (kmh: number): number | null => {
    const k = tr.kmh;
    for (let i = 1; i < k.length; i++) {
      if (kmh <= k[i]!) {
        const a = forces[i - 1];
        const b = forces[i];
        const ra = tr.roadLoadN[i - 1]!;
        const rb = tr.roadLoadN[i]!;
        if (a === null || a === undefined || b === null || b === undefined) return null;
        const s = (kmh - k[i - 1]!) / (k[i]! - k[i - 1]!);
        const road = ra + (rb - ra) * s;
        return Math.min((a + (b - a) * s - road) / movedKg, (drivenGripN(v, road) - road) / massKg);
      }
    }
    return null;
  };
  let t = 0;
  const dv = (120 - 80) / KMH_PER_MPS / ELASTIC_STEPS;
  for (let i = 0; i < ELASTIC_STEPS; i++) {
    const gain = at(80 + (i + 0.5) * dv * KMH_PER_MPS);
    if (gain === null || gain <= 0) return null;
    t += dv / gain;
  }
  return t;
}

/** Speed in first gear up to which the driven wheels spin at full throttle, km/h (0: they never do): the gearbox
 *  model's force at the wheels against the most its tyres pull there (drivenGripN, with the weight transfer). */
export function spinSpeedKmh(v: DesignVehicle, perf: GearboxPerformance): number {
  const tr = perf.traction;
  let top = 0;
  tr.gears[0]?.forEach((f, i) => {
    if (f !== null && f > drivenGripN(v, tr.roadLoadN[i]!)) top = Math.max(top, tr.kmh[i]!);
  });
  return top;
}

// ---------------------------------------------------------------------------------------------------------------------
// The chassis.

type AxlePressures = BuildTyre['bar'];
/** A chassis spec with the cold pressures of its tyres, which a chassis design does not have. */
export const atPressures = (spec: ChassisSpec, bar: AxlePressures): ChassisSpec =>
  bar ? { ...spec, front: { ...spec.front, tyrePressure: bar[0] }, rear: { ...spec.rear, tyrePressure: bar[1] } } : spec;
const chassisKey = (d: ChassisDesign, bar: AxlePressures): string => JSON.stringify(bar ? [d, bar] : d);

/** The suspension model's spec of a chassis design; null when it cannot be built. */
function chassisSpec(d: ChassisDesign, bar: AxlePressures): ChassisSpec | null {
  return remember(chassisSpecs, chassisKey(d, bar), () => {
    try {
      return atPressures(catalogueChassis(d), bar);
    } catch {
      return null;
    }
  });
}

function chassisPerf(d: ChassisDesign, bar?: AxlePressures): ChassisPerformance | null {
  return remember(chassisPerfs, chassisKey(d, bar), () => {
    const spec = chassisSpec(d, bar);
    if (!spec) return null;
    try {
      return evaluateChassis(spec);
    } catch {
      return null;
    }
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Cruise fuel.

/** Fuel at a steady cruise, l/100 km: the engine model finds the throttle (or, in a diesel, the mixture) for the power.
 * @source vehicle/cruise-fuel */
function cruiseFuel(design: Design, rpm: number, kw: number, kmh: number): number | null {
  if (!(rpm > 0) || !(kw > 0)) return null;
  const model = new Model({ ...design, factory: null });
  const diesel = FUELS[design.fuel].diesel;
  const solve = (noBoost: boolean): RpmPoint | null => {
    const at = (x: number): RpmPoint => model.at(CrankRpm(rpm), diesel ? { throttle: 1, lambda: x, noBoost } : { throttle: x, lambda: 1, noBoost });
    // Power rises with throttle and falls with a leaner diesel mixture.
    let lo = diesel ? 9 : 0.04;
    let hi = diesel ? 1.2 : 1;
    if (at(hi).powerKw < kw) return null;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (at(mid).powerKw < kw) lo = mid;
      else hi = mid;
    }
    return at(hi);
  };
  const p = solve(true) ?? solve(false);
  return p && Number.isFinite(p.fuelLh) ? (p.fuelLh / kmh) * 100 : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// The evaluation.

export interface CarPerformance {
  build: CarBuild;
  notes: ResolveNote[];
  donor: CarRecord;
  /** The build as a car record: the donor's with the new mass, weight split, centre of mass and tyres. */
  car: CarRecord;
  vehicle: VehicleSpec;
  engine: BuildEngineParts & {
    perf: Performance;
    reliability: Reliability;
    massKg: number;
    donorMassKg: number;
    /** Peak power as the lap's curve has it (the published one for a catalogue engine), kW, and its speed. */
    peakKw: number;
    peakKwRpm: number;
    /** Peak torque at the gearbox's input, N·m. */
    peakNm: number;
    /** The donor engine's peak torque: what its gearbox was built for. */
    donorPeakNm: number;
  };
  /** Driving mass with the driver, kg, and the change from the donor. */
  massKg: number;
  massDeltaKg: number;
  frontShare: number;
  cgHeightM: number;
  cgShiftMm: number;
  gearboxDesign: GearboxDesign;
  gearbox: GearboxPerformance;
  /** What turns the wheels where it is not the donor's one driven axle: both axles, or another one (driveline.ts). */
  line: DesignLine | null;
  gearboxReliability: GearboxReliability;
  /** The verdict on the donor's own gearbox behind the donor's own engine. */
  donorGearboxVerdict: GearboxVerdictId;
  /** The gearbox's mass and the donor's, kg. */
  gearboxMassKg: number;
  donorGearboxMassKg: number;
  gearboxKind: 'donor' | 'catalogue' | 'design' | 'ideal';
  vmaxKmh: number;
  vmaxGear: number;
  vmaxAtLimiter: boolean;
  /** The donor's electronic limit, which the builder does not carry over, km/h; null when it has none. */
  donorLimitKmh: number | null;
  zeroTo100S: number | null;
  zeroTo400mS: number | null;
  /** 80–120 km/h in fifth, or in top on a box with fewer gears. */
  elasticGear: number;
  eightyTo120S: number | null;
  /** Speed up to which the driven wheels spin at full throttle in first gear, km/h; the donor's as made. */
  spinKmh: number;
  donorSpinKmh: number;
  lap: LapTrace;
  lapTimeS: number;
  lapLevel: LapLevel;
  /** As the suspension designer opens it: without what the build's own discs weigh more or less (carryingBrakes). */
  chassisDesign: ChassisDesign | null;
  chassis: ChassisPerformance | null;
  /** The donor's chassis figures, for what changed with the mass. */
  donorChassis: ChassisPerformance | null;
  fit: EngineFit;
  /** What the build's brakes do, by the brake designer's model, and what the donor's own did on the donor as made. */
  brakes: BrakePerformance;
  donorBrakes: BrakePerformance;
  /** Fuel at a steady 90 and 120 km/h in top gear, l/100 km; null when the engine cannot hold it there. */
  fuel90: number | null;
  fuel120: number | null;
}

/** The donor's chassis design: the suspension catalogue's copy of the donor, or none. */
const donorChassis = (car: CarRecord): ChassisDesign | null => catalogueEntry(car.id)?.design ?? null;

/** The build's evaluation, a heavy part between yields (see the header). @source vehicle/numerics */
export function* evaluateSteps(input: unknown): Generator<void, CarPerformance, void> {
  const { build, notes } = resolveBuildWithNotes(input);
  const donor = donorById(build.donor)!;
  // The donor on the axles the build drives; the body, the bay and the box stay the donor's.
  const base = onAxles(donor, build.driveline);

  // The engines.
  const donorOwn = donorEngine(donor);
  const design = engineDesign(build);
  const perf = enginePerf(design);
  yield;
  const parts = engineParts(build, design, perf);
  yield;
  const donorPerf = enginePerf(donorOwn.design);
  const reliability = engineReliability(parts.design);
  yield;

  // Where the new engine sits and what it weighs.
  const box = engineEnvelope(parts.engine, parts.systems);
  const fit = fitOf(donor, box, donorOwn.box);
  const donorPlaced = inCar(donor, donorOwn.box, donor.packaging!.crankFront);
  const engineDelta = perf.massKg - donorPerf.massKg;

  yield;

  // The gearbox: its own design first, for its mass.
  const type = donorGearboxType(donor);
  const donorBox = donorGearbox(donor);
  const tyre = tyresOf(base, build.tyre);
  const engineId = parts.catalogueId ?? donor.engine;
  const lapTorque = lapTorqueCurve(perf.points, parts.published);
  const g = build.gearbox;
  const kind: CarPerformance['gearboxKind'] = g === null ? 'donor' : 'catalogue' in g ? 'catalogue' : 'design' in g ? 'design' : 'ideal';
  const donorGearboxMassKg = donorBox ? gearboxMassKg(donorBox) : 0;

  const drive = build.driveline && 'design' in build.driveline ? build.driveline.design : null;
  const raisedM = drive ? drive.cgHeightM - ownDriveline(donor.id).cgHeightM : 0;
  const discs = brakesChange(build);

  // The car with the new units, before the gearbox's own mass is known for an ideal box (it weighs the donor's). `box`: the
  // gearbox when it is of another kind than the donor's, which the shafts to a second axle follow.
  const place = (gearboxDelta: number, box?: LaneCar['box']): CarRecord => {
    const turned = drivelineChange(donor, build.driveline, base, box);
    const added = { ...turned, frontKg: turned.frontKg + discs.frontKg, rearKg: turned.rearKg + discs.rearKg };
    const addedKg = added.frontKg + added.middleKg + added.rearKg;
    // An axle moved to the other end may weigh nothing more, and still leans on the other wheels.
    const driveMoved = added.frontKg !== 0 || added.middleKg !== 0 || added.rearKg !== 0;
    if (engineDelta === 0 && gearboxDelta === 0 && !driveMoved && raisedM === 0 && fit.crankDropMm === 0 && !build.tyre) return base;
    const M = drivingMassKg(donor);
    const a = donor.body.wheelbaseM * (1 - donor.body.frontShare);
    const x0 = -a;
    const z0 = cgHeightM(donor);
    const e1 = centre(fit.box);
    const e0 = centre(donorPlaced);
    // The gearbox bolts to the end of the donor engine's crank.
    const gz = engineToCar(donor.mount, [0, 0, donorOwn.box.min[2]]);
    const gAt: Vec3 = [gz[0] + donor.packaging!.crankFront[0], gz[1] + donor.packaging!.crankFront[1], gz[2] + donor.packaging!.crankFront[2]];
    const M1 = M + engineDelta + gearboxDelta + addedKg;
    // The axles weigh on their own wheels, the shafts between them on both alike. Their height is left out, as the
    // drivetrain designer leaves it.
    const driveX = -donor.body.wheelbaseM * (added.rearKg + added.middleKg / 2);
    const x1 = (M * x0 + perf.massKg * e1[0] - donorPerf.massKg * e0[0] + gearboxDelta * gAt[0] + driveX) / M1;
    const z1 = ((M + addedKg) * z0 + perf.massKg * e1[2] - donorPerf.massKg * e0[2] + gearboxDelta * gAt[2]) / M1 + raisedM;
    const moved = engineDelta !== 0 || gearboxDelta !== 0 || driveMoved || fit.crankDropMm !== 0 || raisedM !== 0;
    return {
      ...base,
      engine: engineId,
      massKg: Kilograms(donor.massKg + engineDelta + gearboxDelta + addedKg),
      body: moved ? { ...donor.body, frontShare: 1 + x1 / donor.body.wheelbaseM, cgHeightM: Metres(z1) } : donor.body,
      tyre: tyreRecord(base, build.tyre),
    };
  };

  const otherBox = (own: GearboxDesign): LaneCar['box'] | undefined => (build.driveline && own.type !== type ? designBuild(own).box.spec : undefined);

  let gearboxDesign: GearboxDesign;
  let lapBox: LapBox;
  let gearboxMassKgNow = donorGearboxMassKg;
  let car: CarRecord;
  if (kind === 'ideal') {
    const ideal = (g as { ideal: IdealGearbox }).ideal;
    const guess = (now: CarRecord): GearboxDesign => {
      const vehicle = { ...vehicleSpec(now), roadLoad: buildRoadLoad(donor, now) };
      // A first guess as the lap's stand-in box has it: top gear at the limiter where full power meets the road load.
      const vtop = topSpeed(vehicle, lapTorque.peakPowerW, DRIVELINE.efficiency);
      return idealDesign(donor, type, ideal, ((parts.design.rpmLimit / RPM_PER_RAD_S) * vehicle.tyreRadiusM) / vtop);
    };
    car = place(0);
    gearboxDesign = guess(car);
    // The stand-in for a dual-clutch box is a transaxle, whose shafts to a second axle are lighter.
    const other = otherBox(gearboxDesign);
    if (other) gearboxDesign = guess((car = place(0, other)));
    lapBox = { kind: 'ideal', ideal };
  } else {
    const own = kind === 'donor' ? donorBox! : kind === 'catalogue' ? gearboxCopy((g as { catalogue: string }).catalogue) : (g as { design: GearboxDesign }).design;
    // A new box's copy picks its teeth, and its mass builds it: two heavy parts.
    if (kind !== 'donor') yield;
    gearboxMassKgNow = kind === 'donor' ? donorGearboxMassKg : gearboxMassKg(own);
    car = place(gearboxMassKgNow - donorGearboxMassKg, otherBox(own));
    gearboxDesign = own;
    lapBox = { kind: 'donor' };
  }
  const roadLoad = buildRoadLoad(donor, car);
  const vehicle: VehicleSpec = { ...vehicleSpec(car), roadLoad };
  const plainLine = buildLine(donor, build.driveline, car, otherBox(gearboxDesign));
  // The gearbox design has one size: where the axles were given one each, the drive is told both.
  const line = plainLine && build.tyre?.other && !plainLine.car ? { ...plainLine, tyres: { size: car.tyre.size, sizeRear: car.tyre.sizeRear! } } : plainLine;
  gearboxDesign = rebaseGearbox(gearboxDesign, donor, car, roadLoad, build, engineId, tyre, line);
  yield;

  // The gearbox model with this engine.
  let designEngine: DesignEngine | undefined;
  if (!parts.catalogueId) {
    const d = parts.design;
    designEngine = { key: JSON.stringify(d), map: torqueMapFor(d, perf, d.factory?.published ?? null), firingPerRev: (parts.engine.cylinders.length * 360) / parts.engine.cycle };
  }
  // The stand-in box takes the donor's clutch, which a stronger engine would slip: an ideal box has one that holds.
  const holding = (d: GearboxDesign): GearboxDesign => {
    const nm = CLUTCH_RESERVE * peakTorque(designVehicle(d, designEngine).map).nm;
    if (clutchHoldNm(d) >= nm) return d;
    const clamped = resolveGearboxDesign({ ...d, clampN: clampToHold(d, nm) });
    if (clutchHoldNm(clamped) >= 0.999 * nm || d.clutch === 'wet') return clamped;
    // One disc has no spring strong enough: two.
    const twin: GearboxDesign = { ...clamped, clutch: 'twin-dry' };
    return resolveGearboxDesign({ ...twin, clampN: clampToHold(twin, nm) });
  };
  if (kind === 'ideal') gearboxDesign = holding(gearboxDesign);
  // The donor's own line follows from the design, unless the build gave its axles a size each.
  const run = (d: GearboxDesign): GearboxPerformance =>
    remember(gearboxes, JSON.stringify([d, designEngine?.key ?? null, ...(build.driveline || line?.tyres ? [line] : [])]), () => evaluateGearbox(d, designEngine, line));
  // The core of a driveline, and its masses, are a heavy part of their own.
  if (line) {
    lineModel(gearboxDesign, line, designEngine);
    yield;
  }
  if (kind === 'ideal') {
    // The guess runs on the stand-in's efficiency and the published peak; the gearbox model's own top-gear power then
    // puts v_max at the engine's peak power, so the ideal box is never the one that holds the car back.
    const guess = run(gearboxDesign);
    const stretch = peakPowerStretch(guess, roadLoad);
    yield;
    if (stretch !== null) {
      const overallTop = guess.gears[guess.gears.length - 1]!.overall / stretch;
      gearboxDesign = holding(rebaseGearbox(idealDesign(donor, type, (g as { ideal: IdealGearbox }).ideal, overallTop), donor, car, roadLoad, build, engineId, tyre, line));
      if (line) {
        lineModel(gearboxDesign, line, designEngine);
        yield;
      }
    }
  }
  const gearbox = run(gearboxDesign);
  const gearboxReliability = assessGearbox(gearbox);
  // The donor's own box laps as the canonical lap drives it (lapPowertrain) only with its own final drive: that path
  // knows nothing of the build's, so with another final drive (the panel rounds it to 0.01) it laps on the new overall
  // ratios, as any other box. The same goes for a build on other axles. A donor whose canonical lap runs on the stand-in box
  // stays on it, or a final drive would seem to move the lap by what separates the two boxes.
  if (kind !== 'ideal' && (lapCarDrive(donor.id) || lapAwdDrive(donor.id)) && (build.driveline || kind === 'catalogue' || kind === 'design' || (kind === 'donor' && build.finalDrive !== null && Math.abs(build.finalDrive - donorBox!.finalDrive) > 0.005))) {
    lapBox = { kind: 'real', gears: gearbox.gears.map((x) => ({ overall: x.overall, efficiency: x.efficiency })) };
  }
  yield;

  // The chassis.
  const ownChassis = build.suspension === null ? donorChassis(donor) : 'catalogue' in build.suspension ? (catalogueEntry(build.suspension.catalogue)?.design ?? null) : build.suspension.design;
  const placed = ownChassis ? chassisInCar(ownChassis, car) : null;
  // A chosen split of the drive reaches the chassis too; the donor's own axles keep what its chassis design says.
  const driveFront = build.driveline && drivenFrontShare(build.driveline);
  // Within the suspension designer's own range (0.1 to 0.9), so its page opens the same chassis.
  const chassisDesign = placed && driveFront !== null ? { ...placed, driveFront: Math.min(FRONT_SHARE.max, Math.max(FRONT_SHARE.min, driveFront)) } : placed;
  const onWheels = chassisDesign && carryingBrakes(chassisDesign, build);
  // The chassis's spec and its model are two heavy parts.
  if (onWheels) chassisSpec(onWheels, build.tyre?.bar);
  yield;
  const chassis = onWheels ? chassisPerf(onWheels, build.tyre?.bar) : null;
  yield;
  const donorOwnChassis = donorChassis(donor);
  const donorChassisDesign = donorOwnChassis ? chassisInCar(donorOwnChassis, donor) : null;
  if (donorChassisDesign) chassisSpec(donorChassisDesign, undefined);
  yield;
  const donorChassisPerf = donorChassisDesign ? chassisPerf(donorChassisDesign) : null;
  yield;

  // The lap.
  const pt = buildLapPowertrain(parts.design, parts.published, vehicle, perf, lapBox);
  const lap = buildLap(car, donor, vehicle, tyre.id, pt);
  yield;

  // Cruise fuel in top gear.
  const top = gearbox.gears[gearbox.gears.length - 1]!;
  const cruise = (kmh: number): number | null => {
    const v = kmh / KMH_PER_MPS;
    const rpm = (kmh / top.kmhPer1000) * 1000;
    if (rpm < perf.idleRpm || rpm > parts.design.rpmLimit) return null;
    const kw = (roadLoadN(vehicle.roadLoad, MetresPerS(v), Radians(0)) * v) / top.efficiency / 1000;
    return cruiseFuel(parts.design, rpm, kw, kmh);
  };
  const fuel90 = cruise(90);
  yield;
  const fuel120 = cruise(120);

  // The donor's own gearbox in the donor as made: what the new engine's torque and the verdict are measured against.
  const donorFactory = donorBox ? remember(gearboxes, JSON.stringify([donorBox, null]), () => evaluateGearbox(donorBox)) : gearbox;
  const elasticGear = Math.min(5, gearbox.gears.length);
  // The car the gearbox model drove (cached by evaluateGearbox): its tyres and axle loads for the grip.
  const gearboxVehicle = modelVehicle(gearboxDesign, designEngine, line);
  const M = drivingMassKg(car);
  yield;

  // The brakes, on the car and the gears of this build; the donor's on the donor as made.
  const donorBrakes = yield* rememberSteps(brakePerfs, donor.id, () => brakeSteps(donorOf(donor.id), factoryBrakes(donor.id)));
  yield;
  const brakes = isFactory(build)
    ? donorBrakes
    : yield* rememberSteps(brakePerfs, JSON.stringify([car, build.brakes, build.driveline, gearboxDesign, designEngine?.key ?? null]), () => brakeSteps(brakeDonor({ build, donor, car, vehicle, geared: gearboxVehicle, gears: gearbox.gears }), brakesOfBuild(build)));
  return {
    build,
    notes,
    donor,
    car,
    vehicle,
    engine: {
      ...parts,
      perf,
      reliability,
      massKg: perf.massKg,
      donorMassKg: donorPerf.massKg,
      peakKw: lapTorque.peakPowerW / 1000,
      peakKwRpm: perf.peakPower.rpm,
      peakNm: gearbox.peakTorqueNm,
      donorPeakNm: donorFactory.peakTorqueNm,
    },
    massKg: M,
    massDeltaKg: M - drivingMassKg(donor),
    frontShare: car.body.frontShare,
    cgHeightM: cgHeightM(car),
    cgShiftMm: Math.round((cgHeightM(car) - cgHeightM(donor)) * 1000),
    gearboxDesign,
    gearbox,
    line,
    gearboxReliability,
    donorGearboxVerdict: assessGearbox(donorFactory).verdict,
    gearboxMassKg: gearboxMassKgNow,
    donorGearboxMassKg,
    gearboxKind: kind,
    vmaxKmh: gearbox.vmaxKmh,
    vmaxGear: gearbox.vmaxGear,
    vmaxAtLimiter: gearbox.vmaxAtLimiter,
    donorLimitKmh: donor.published.vmaxLimited ? donor.published.vmaxKmh : null,
    zeroTo100S: gearbox.zeroTo100S,
    zeroTo400mS: gearbox.zeroTo400mS,
    elasticGear,
    eightyTo120S: elasticity(gearbox, gearboxVehicle, elasticGear, M),
    spinKmh: spinSpeedKmh(gearboxVehicle, gearbox),
    donorSpinKmh: donorBox ? spinSpeedKmh(modelVehicle(donorBox), donorFactory) : spinSpeedKmh(gearboxVehicle, gearbox),
    lap,
    lapTimeS: lap.lapTime,
    lapLevel: CANONICAL_LAP_LEVEL,
    chassisDesign,
    chassis,
    donorChassis: donorChassisPerf,
    brakes,
    donorBrakes,
    fit,
    fuel90,
    fuel120,
  };
}

/** The build's evaluation in one go. */
export function evaluateBuild(input: unknown): CarPerformance {
  const steps = evaluateSteps(input);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Oil and wear on the lap: slow, so the page runs it after a pause.

export interface OilAndWear {
  /** The oil model on the build's lap; null for a rotary, which the oil model does not cover. */
  oil: LubeSummary | null;
  /** The least oil over the pickup's screen on the lap, mm (a wet pan), and the least in the tank, litres (a dry
   *  sump's): how much reserve the oil quantity leaves even where nothing starves. NaN where the sump has none. */
  minImmersionMm: number;
  minTankL: number;
  /** Share of the engine's life the lap uses by the engine designer's reliability model (wearNow over the lap). */
  wearPerLap: number;
}

/** Steps of the oil model between the yields of oilAndWearSteps: a few milliseconds of work. @source vehicle/numerics */
const OIL_SLICE = 500;

/** Oil and wear on the lap, the oil model's laps sliced between yields so a page spreads it over frames (the same
 *  result as one go: LubeRunner.advance slices exactly). */
export function* oilAndWearSteps(p: CarPerformance): Generator<void, OilAndWear, void> {
  const { engine, lap, vehicle } = p;
  let oil: LubeSummary | null = null;
  let minImmersionMm = Number.NaN;
  let minTankL = Number.NaN;
  if (!engine.engine.isRotary) {
    const place = engine.systems.well?.place ?? 'middle';
    const runner = oilRunner(engine.engine, engine.systems, vehicle, lap, { kind: engine.systems.sump, oilDeltaL: 0, accumulator: false, place });
    while (!runner.advance(OIL_SLICE)) yield;
    const run = runner.run;
    oil = run.summary;
    const least = (a: Float32Array): number => (a.length ? a.reduce((m, v) => Math.min(m, v), Infinity) : Number.NaN);
    if (engine.systems.sump === 'dry') minTankL = least(run.tankL);
    else minImmersionMm = least(run.immersion);
  }
  let wear = 0;
  for (let i = 0; i < lap.t.length; i++) {
    const dt = (i + 1 < lap.t.length ? lap.t[i + 1]! : lap.lapTime) - lap.t[i]!;
    wear += wearNow(engine.reliability, CrankRpm(lap.rpm[i]!), lap.throttle[i]!).rate * dt;
  }
  return { oil, minImmersionMm, minTankL, wearPerLap: wear };
}

export function oilAndWear(p: CarPerformance): OilAndWear {
  const steps = oilAndWearSteps(p);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
