// What a design does on its donor: the figures of the panel. Nothing here is a second model: the stops and the descent
// are the heat runs of src/brakes/runs/ with their protocols, only in steps so coarse that all of them come at once
// (COARSE; tests/brake-designer.test.ts holds them to the fine runs), and the rest is the core's statics (statics.ts).
//
// The work comes in portions (evaluateSteps), so a page may spread it over its frames; laps of a track take
// much longer and have steps of their own (trackSteps). Pure: the same design on the same donor gives the same
// bits. No t().

import { COLD_MU, padForce, selfLocks, shoeTerms } from '../brakes/friction.ts';
import { boilingPoint } from '../brakes/fluid.ts';
import { descentRun } from '../brakes/runs/descent.ts';
import type { HeatResult } from '../brakes/runs/heat-record.ts';
import { STAND_MAX, type HeatRun, type HeatRunOptions, type HeatSteps } from '../brakes/runs/heat-run.ts';
import { lapsRun } from '../brakes/runs/laps.ts';
import { stopsRun } from '../brakes/runs/ten-stops.ts';
import type { BrakeSpec, Shoes, WheelBrake } from '../brakes/spec.ts';
import { heatBody } from '../brakes/thermal.ts';
import { S, type Celsius, type Kg, type M, type Ms, type N, type Pa } from '../brakes/units.ts';
import type { LapTrace } from '../vehicle/lap.ts';
import { RL } from '../vehicle/wheel-bus.ts';
import type { BrakeDesign } from './design.ts';
import type { BrakeDonor } from './donor.ts';
import { ColdStatics } from './statics.ts';
import { airflowOf, brakesToSpec } from './to-spec.ts';

/** A pair of figures, of the front axle and of the rear one. */
export type PerAxle<T> = readonly [T, T];

/** One stop of a row. */
export interface StopResult {
  readonly metres: M;
  /** The most the foot pressed. */
  readonly pedalN: N;
  /** m/s² that the foot had no force left for. */
  readonly missing: number;
}

/** The pedal of a stop at 1 g with cold brakes. */
export interface PedalFigures {
  readonly forceN: N;
  readonly pressure: Pa;
  readonly travelM: M;
  /** How much of the master cylinder's stroke it takes. */
  readonly strokeUse: number;
  /** How hard each axle's pads are pressed on the disc, force over their area; NaN for a drum. */
  readonly onPads: PerAxle<Pa>;
}

export interface BrakePerformance {
  /** The speed the stops are from, and the hardest the tyres slow the car, g. */
  readonly fromMs: Ms;
  readonly tyreG: number;
  /** The road's share of dry friction. */
  readonly roadMu: number;
  readonly first: StopResult;
  readonly tenth: StopResult;
  /** The tenth stop's way over the first's, and the foot's force. */
  readonly fade: { readonly metres: number; readonly pedal: number };
  /** Null when no foot gets 1 g out of the brakes. */
  readonly pedal1g: PedalFigures | null;
  /** The hardest a leg slows the car with the brakes cold, whatever the tyres hold, g. */
  readonly footG: number;
  /** The hardest it slows this car on its tyres, every wheel held at its own limit, g, and the axle whose brakes give its tyres the least. */
  readonly held: { readonly g: number; readonly weak: 0 | 1 };
  /** The hardest a driver slows it on its tyres with every wheel turning, g: without an anti-lock the first wheel to lock ends it. */
  readonly bestG: number;
  /** z_cr, g: from it the rear axle would lock first; null when it never does. */
  readonly criticalG: number | null;
  /** The hardest stop when something has failed, g: the booster; and each circuit. */
  readonly noBoosterG: number;
  readonly brokenG: readonly [number, number];
  /** °C after ten stops: the rings as they are left, and the rubbed faces at their hottest. */
  readonly stops: { readonly ring: PerAxle<Celsius>; readonly face: PerAxle<Celsius> };
  /** Of the descent with the stand after it. */
  readonly descent: {
    readonly ring: PerAxle<Celsius>;
    readonly fluid: Celsius;
    /** From the hottest fluid of either run to its boiling, K. */
    readonly margin: number;
    readonly boils: Celsius;
    /** s from the top at which the car could no longer be held; null: it was. */
    readonly lostAt: S | null;
  };
  /** Slopes, rise over way: what the parking brake holds, and what the rear tyres do. */
  readonly parking: { readonly brake: number; readonly tyres: number };
  /** The disc or the drum of one wheel of each axle, with its hat [the hat is an estimate]. */
  readonly discKg: PerAxle<Kg>;
  /** Shoes that lock themselves with cold linings, forward: whose. */
  readonly selfLock: { readonly front: boolean; readonly rear: boolean; readonly parking: boolean };
}

/** Steps and nodes of the quick runs. The descent is so slow that one node of the ring does. */
const COARSE: Readonly<HeatSteps> = { ramp: S(0.02), brake: S(0.2), accelerate: S(0.5), descend: S(8), stand: S(60) };
const STOP_NODES = 3;
const DESCENT_NODES = 1;
/** Steps of a run between two yields. */
const PORTION_MS = 4;

/** Specific heat of the metal a hat is made of, J/(kg·K): iron, or aluminium. It turns the thermal model's hat back to a mass. */
const HAT_METAL = { 'one-piece': 460, 'two-piece': 900 } as const;

export function discKg(brake: WheelBrake): Kg {
  const { mass, hatHeatJK } = heatBody(brake);
  return (mass + hatHeatJK / HAT_METAL[brake.kind === 'disc' ? brake.hat : 'one-piece']) as Kg;
}

const locksItself = (shoes: Shoes): boolean => selfLocks(shoeTerms(shoes), COLD_MU[shoes.lining], true);
const drumLocks = (brake: WheelBrake): boolean => brake.kind === 'drum' && locksItself(brake);

function* finished(run: HeatRun): Generator<void, HeatRun> {
  while (!run.advance(PORTION_MS)) yield;
  return run;
}

function pedalAt(z: number, statics: ColdStatics, spec: BrakeSpec): PedalFigures | null {
  const forceN = statics.footFor(z);
  if (forceN === null) return null;
  statics.press(forceN);
  const { circuit, stroke, pedalTravelM, pressure } = statics.state;
  const onPads = (brake: WheelBrake, w: number): Pa => (brake.kind === 'disc' ? padForce(brake.calliper, pressure[w]! as Pa) / brake.padAreaM2 : NaN) as Pa;
  return {
    forceN,
    pressure: Math.max(circuit[0]!, circuit[1]!) as Pa,
    travelM: pedalTravelM,
    strokeUse: Math.max(stroke[0]!, stroke[1]!) / spec.master.strokeM,
    onPads: [onPads(spec.front, 0), onPads(spec.rear, RL)],
  };
}

const heatOf = (d: BrakeDesign): HeatRunOptions => ({ airflow: airflowOf(d), steps: COARSE });

/** The ten stops of a design, as its figures take them and its scene shows them. */
export const stopsOf = (d: BrakeDesign, donor: BrakeDonor, spec: BrakeSpec = brakesToSpec(d)): HeatRun => stopsRun(donor.heat, spec, { from: donor.from }, { ...heatOf(d), nodes: STOP_NODES });

/** Its long descent with the time parked after it, s. */
export const descentOf = (d: BrakeDesign, donor: BrakeDonor, stand: S, spec: BrakeSpec = brakesToSpec(d)): HeatRun => descentRun(donor.heat, spec, {}, { ...heatOf(d), nodes: DESCENT_NODES, stand });

/** The figures of a design in portions of a few milliseconds. */
export function* evaluateSteps(d: BrakeDesign, donor: BrakeDonor): Generator<void, BrakePerformance> {
  const spec = brakesToSpec(d);
  const row = yield* finished(stopsOf(d, donor, spec));
  yield;
  const descent = yield* finished(descentOf(d, donor, STAND_MAX, spec));
  yield;

  const result = ({ metres, pedalN, missing }: (typeof stops)[number]): StopResult => ({ metres, pedalN, missing });
  const { stops, fluidMax: fluidOfStops } = row.result;
  const first = stops[0]!;
  const tenth = stops.at(-1)!;
  const face = (k: 0 | 1): Celsius => Math.max(...stops.map((s) => s.face[k])) as Celsius;
  const fluid = descent.result.fluidMax;
  const boils = boilingPoint(spec.fluid);
  const statics = new ColdStatics(spec, donor.body, donor.radii);
  const { tyreG } = donor;
  const heldG = statics.heldG(tyreG);
  return {
    fromMs: donor.from,
    tyreG,
    roadMu: donor.roadMu,
    first: result(first),
    tenth: result(tenth),
    fade: { metres: tenth.metres / first.metres, pedal: tenth.pedalN / first.pedalN },
    pedal1g: pedalAt(1, statics, spec),
    footG: statics.fullFootG(),
    held: { g: heldG, weak: statics.weakAxle(tyreG, heldG) },
    bestG: statics.bestG(tyreG),
    criticalG: statics.criticalG(),
    noBoosterG: statics.noBoosterG(tyreG),
    brokenG: statics.brokenG(tyreG),
    stops: { ring: tenth.after, face: [face(0), face(1)] },
    descent: { ring: [...descent.watch.hottest], fluid, boils, margin: boils - Math.max(fluid, fluidOfStops), lostAt: descent.result.lostAt },
    parking: { brake: statics.parkingGrade(), tyres: statics.parkingTyreGrade(tyreG) },
    discKg: [discKg(spec.front), discKg(spec.rear)],
    selfLock: { front: drumLocks(spec.front), rear: drumLocks(spec.rear), parking: spec.parking.kind === 'drum-in-disc' && locksItself(spec.parking.shoes) },
  };
}

/** The figures of a design at once. */
export function evaluateBrakes(d: BrakeDesign, donor: BrakeDonor): BrakePerformance {
  const steps = evaluateSteps(d, donor);
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

/** What the discs and the fluid come to on the site's canonical lap, driven at the tyres' limit. */
export interface TrackPerformance {
  readonly laps: number;
  /** The hottest of each ring, °C, and the fluid when the last lap ends. */
  readonly ring: PerAxle<Celsius>;
  readonly fluid: Celsius;
}

/** Laps in which a disc comes to the temperature it keeps. */
export const TRACK_LAPS = 5;

/** The figures of a run of laps, whoever drove it. */
export function trackOf({ laps, fluidMax }: Pick<HeatResult, 'laps' | 'fluidMax'>): TrackPerformance {
  const hottest = (k: 0 | 1): Celsius => Math.max(...laps.map((lap) => lap.hottest[k])) as Celsius;
  return { laps: laps.length, ring: [hottest(0), hottest(1)], fluid: fluidMax };
}

/** The laps of a design, in portions: tenths of a second of work in all, so the page asks for them after the rest. `trace` is heatLapOf's for the donor. */
export function* trackSteps(d: BrakeDesign, donor: BrakeDonor, trace: LapTrace): Generator<void, TrackPerformance> {
  return trackOf((yield* finished(lapsRun(donor.heat, brakesToSpec(d), trace, { laps: TRACK_LAPS }, { airflow: airflowOf(d) }))).result);
}
