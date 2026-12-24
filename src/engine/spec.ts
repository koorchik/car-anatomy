// Declarative description of an engine. Everything the 3D model, the sound and
// the charts need is derived from these fields (see kinematics.ts).

import type { CrankDegrees, CrankRpm, Degrees, Kilograms, Metres, MetricHp, Millimetres, Seconds } from '../shared/units.ts';
import type { SuperchargerKind, SystemsSpec } from './systems-spec.ts';
import type { VariableValves } from './valve-control.ts';

export type Fuel = 'petrol' | 'diesel';
export type Aspiration = 'na' | 'turbo' | 'twin-turbo' | 'quad-turbo' | 'supercharged';
export type Valvetrain = 'dohc' | 'sohc' | 'ohv';

export type Family = 'inline' | 'vee' | 'flat' | 'narrow' | 'rotary';

export type LayoutDef =
  /** All cylinders in one row. `tilt` leans the whole engine for installation (deg). */
  | { kind: 'inline'; tilt?: Degrees }
  /**
   * Two banks on a shared crank. `numbering` says how cylinder numbers map to banks:
   * alternating: 1,3,5.. on bank A and 2,4,6.. on bank B; sequential: first half A, second half B.
   * `bankA` is the angle of bank A from vertical, clockwise seen from the front.
   */
  | { kind: 'vee'; bankA: Degrees; bankB: Degrees; numbering: 'alternating' | 'sequential' }
  /** Horizontally opposed. Each cylinder has its own crank pin. */
  | { kind: 'boxer'; numbering: 'alternating' | 'sequential' }
  /** Single head over a very narrow zig-zag of cylinders. */
  | { kind: 'vr'; narrow: Degrees }
  /** Two VR banks on one crank. */
  | { kind: 'w'; between: Degrees; narrow: Degrees }
  | { kind: 'wankel'; rotors: number; R: Millimetres; e: Millimetres; width: Millimetres };

export interface ExhaustDef {
  /** Cylinder numbers that meet in the same collector. Each group gets its own pipe. */
  groups: number[][];
  /** Stereo position of each group, -1..1. */
  pans?: number[];
  /** Primary pipe length in metres, one value or one per cylinder number (index n-1). */
  headerM: Metres | Metres[];
  /** Length from collector to muffler, metres. */
  pipeM: Metres;
  /** 0 = heavy road muffler, 1 = open race exhaust. */
  open: number;
  /** Non-linear wave steepening at high load; makes the note raspier. */
  rasp: number;
}

export interface Article {
  /** One-sentence answer to "what is this engine known for". */
  lead: string;
  /** How the mechanism is arranged and why. */
  how: string;
  /** Why it sounds the way it does. */
  sound: string;
  pros: string[];
  cons: string[];
  /** Real cars or machines that use this layout. */
  cars: string[];
}

/** Crank degrees after firing TDC. Defaults to a typical road cam. */
export interface ValveTiming {
  exhaustOpen: CrankDegrees;
  exhaustClose: CrankDegrees;
  intakeOpen: CrankDegrees;
  intakeClose: CrankDegrees;
}

/** Only engines from the designer set these. The catalogue derives sizes from the bore. */
export interface ValveSizes {
  intake: Millimetres;
  exhaust: Millimetres;
  lift: Millimetres;
}

/** Behaviour computed by the designer's performance model. */
export interface EngineTuning {
  /** Net torque over normalised speed, 0 to 1.2 of redline, peak = 1. */
  torqueTable?: number[];
  boostLagS?: Seconds;
  /** False when the engine can't sustain itself: the starter turns it and nothing happens. */
  catches?: boolean;
  intakeM?: Metres;
  /** Kind of the compressor the crank turns; false without one. */
  supercharger?: SuperchargerKind | false;
  /** Manifold pressure ratio the compressor gives at full load. */
  boostRatio?: number;
  flywheelKg?: Kilograms;
  counterweightMm?: Millimetres;
  /** Piston, pin, rings and a third of the rod of one cylinder, kg. Sizes the balance arrows. */
  reciprocatingKg?: Kilograms;
  /** Rest of the rod and the crankpin share of one cylinder, which turn with the crank, kg. */
  rotatingKg?: Kilograms;
  /** One rotor of a Wankel, kg. */
  rotorKg?: Kilograms;
  /** As in the designer: 1 shaft cancels what is left of the first order, 2 the second order as well. */
  balanceShafts?: 0 | 1 | 2;
  /** Loudness correction measured for this exact engine. */
  trim?: number;
}

export interface EngineSpec {
  id: string;
  family: Family;
  /** Short name stamped behind the model, e.g. "V8". */
  badge: string;
  /** Column in the engine table: number of cylinders (rotors count as such). */
  cylinders: number;
  title: string;
  /** Real engine used for all concrete figures. */
  example: string;
  fuel: Fuel;
  aspiration: Aspiration;
  /** mm. Wankel engines ignore these and use R/e/width from the layout. */
  bore: Millimetres;
  stroke: Millimetres;
  /** Connecting rod length / stroke. */
  rodRatio: number;
  compression: number;
  layout: LayoutDef;
  firingOrder: number[];
  /** Crank degrees between successive firings. Defaults to an even split of the cycle. */
  firingIntervals?: CrankDegrees[];
  valvetrain: Valvetrain;
  valvesPerCyl: 2 | 3 | 4 | 5;
  idleRpm: CrankRpm;
  redlineRpm: CrankRpm;
  /** Seconds to climb from idle to redline at full throttle with no load. */
  revTimeS: Seconds;
  /** 0 = silky idle, 1 = lumpy. Scales cycle-to-cycle variation. */
  rough: number;
  /** Lift-off pops from the exhaust. */
  pops: number;
  /** Audible share of the turbo's whistle, 0 to 1. */
  turboWhine: number;
  /** Power one turbo is sized for, drawn to scale. Zero without a turbo. */
  turboHp: MetricHp;
  /** Audible share of the boost dumped when the throttle closes, 0 to 1. */
  blowoff: number;
  exhaust: ExhaustDef;
  /** Paint on the cam covers. */
  coverColor: string;
  blockMaterial: 'aluminium' | 'iron';
  article: Article;
  /** Short note when a figure could not be confirmed against a primary source. */
  verifyNote?: string;
  timing?: ValveTiming;
  valves?: ValveSizes;
  /** Variable valve gear. Only engines that have some. `timing` is then its park position. */
  vvt?: VariableValves;
  tuning?: EngineTuning;
  /** Oil, coolant, fuel, ignition and air hardware, for the systems layers. Built by hand in tests without it. */
  systems?: SystemsSpec;
}
