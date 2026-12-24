// What a car's brakes are, as plain data: one brake per axle (a disc or a drum), two hydraulic circuits, the booster,
// the pedal and the electronics. Everything the section computes, draws and lets a visitor change starts from this
// record; what follows from it lives in hydraulics.ts (foot to pressure) and friction.ts (pressure to torque).
// Lengths in metres, forces in newtons, pressures in pascals; the field's name ends in its unit.
//
// No DOM, no Three.js, no t(): the worklet, the workers and the scripts run it. Model: docs/brake-model.md.

import { FL, FR, RR } from '../vehicle/wheel-bus.ts';
import type { Deg, M, M2, N, Pa, Plain } from './units.ts';

/** How the rubbing faces are worked: holes, blind dimples or grooves. */
export type DiscFace = 'plain' | 'drilled' | 'dimpled' | 'grooved';
export type DiscMaterial = 'iron' | 'carbon-ceramic';
/**
 * Pads by their use, and the lining of a drum's shoes; their cold friction stands in friction.ts. A street pad is the
 * one its maker sells for a road car's disc, so on a carbon-ceramic disc it is another compound than on an iron one.
 */
export type PadCompound = 'street' | 'track-day' | 'race' | 'lining';

export interface Calliper {
  /**
   * Floating: pistons on one side only, the bracket slides on its pins and pulls the other pad on.
   * Fixed: the same pistons on both sides, the bracket stays.
   */
  kind: 'floating' | 'fixed';
  /** Diameters of the pistons of one side: a six-piston fixed calliper has three here. */
  pistonsM: readonly M[];
}

export interface DiscBrake {
  kind: 'disc';
  /** Outer diameter, and the inner one of the rubbing face. */
  outerM: M;
  innerM: M;
  thicknessM: M;
  /** Iron on each side of the vanes; of a solid disc half its thickness. */
  cheekM: M;
  /** Vanes between the cheeks, 0 for a solid disc. */
  vanes: number;
  face: DiscFace;
  /** A two-piece disc has its ring on a hat of another metal and grows freely. */
  hat: 'one-piece' | 'two-piece';
  material: DiscMaterial;
  calliper: Calliper;
  /** Rubbing area of one pad. */
  padAreaM2: M2;
  /** Radius at which the pads' friction acts. */
  effectiveRadiusM: M;
  pad: PadCompound;
}

/**
 * Simplex: both shoes on fixed pivots side by side, one leading and one trailing. Duplex: the pivots at opposite ends
 * with a cylinder each, both leading forwards and both trailing backwards. Duo-servo: the shoes float, joined by a
 * link, and the one the drum drags along presses the other against the anchor.
 */
export type ShoeLayout = 'simplex' | 'duplex' | 'duo-servo';

/** The shoes in their drum, whatever presses them. Both shoes are alike. */
export interface Shoes {
  /** Inner radius of the drum and width of the lining. */
  radiusM: M;
  widthM: M;
  layout: ShoeLayout;
  /** Where the lining starts and ends, as angles at the drum's centre from the shoe's pivot (duo-servo: its link). */
  arcDeg: readonly [Deg, Deg];
  /** From the drum's centre to the pivot, and from the pivot to the line of the cylinder. */
  pivotM: M;
  armM: M;
  lining: PadCompound;
}

export interface DrumBrake extends Shoes {
  kind: 'drum';
  /** Bore of the wheel cylinder; each shoe has one piston of it. */
  cylinderM: M;
}

export type WheelBrake = DiscBrake | DrumBrake;

/** What pulls the parking brake on: a force and how many times larger it stands on the end of each shoe of one wheel. */
export interface ParkingPull {
  by: 'hand' | 'motor';
  /** The most the lever gets by the rule (FMVSS 135: 400 N by hand), or the motor's pull. */
  forceN: N;
  /** Force on each shoe's end over it, the lever, the cables' split and their losses counted. */
  ratio: number;
}

export type ParkingBrake =
  /** Shoes of their own inside the rear disc's hat. */
  | { kind: 'drum-in-disc'; shoes: Shoes; pull: ParkingPull }
  /** A cable on the rear drum's own shoes. */
  | { kind: 'cable-drum'; pull: ParkingPull }
  /** A motor on the rear calliper; the force with which it presses each pad. */
  | { kind: 'calliper'; clampN: N };

export type Booster =
  | { kind: 'none' }
  /**
   * A vacuum servo on the pushrod: it multiplies the foot by `gain` until the diaphragm has all the vacuum on it, at
   * `kneeN` on the pushrod, and adds a constant force from there on.
   */
  | { kind: 'vacuum'; gain: number; kneeN: N }
  /** A vacuum servo in the line of one circuit, behind the master cylinder: the other circuit gets the foot alone. */
  | { kind: 'line-vacuum'; circuit: CircuitIndex; gain: number; kneePa: Pa }
  /** A motor on the pushrod: the same law, its knee where the motor gives all it has. */
  | { kind: 'electromechanical'; gain: number; assistMaxN: N }
  /**
   * The foot presses a simulator, a spring, and a pump makes the pressure it asks for. When that fails, valves open the
   * straight way from the foot to the wheels.
   */
  | { kind: 'by-wire'; paPerN: number; maxPa: Pa; simulatorNPerM: number };

/** Front-rear: circuit 0 is the front axle. Diagonal: circuit 0 is the left front with the right rear wheel. */
export type CircuitLayout = 'front-rear' | 'diagonal';
export type CircuitIndex = 0 | 1;

/** What holds the rear pressure back: above the knee it grows by `slope` of the front's. */
export interface RearLimiter {
  /** A valve in the rear lines when left out; a spring between the pedal and the rear circuit's own master cylinder. */
  by?: 'pedal-spring';
  kneePa: Pa;
  slope: number;
}

export interface BrakeFluid {
  kind: 'DOT 3' | 'DOT 4' | 'DOT 5.1';
  /** Share of water by mass: 0 fresh, 0.037 the wet fluid of FMVSS 116. */
  water: number;
}

export interface BrakeSpec {
  front: WheelBrake;
  rear: WheelBrake;
  circuits: CircuitLayout;
  booster: Booster;
  /** The tandem master cylinder: its bore and the travel of each of its two pistons. */
  master: { boreM: M; strokeM: M };
  /** Pushrod force over the foot's, and pedal travel over the pushrod's. */
  pedalRatio: number;
  rearLimiter: RearLimiter | null;
  parking: ParkingBrake;
  fluid: BrakeFluid;
  abs: boolean;
  esp: boolean;
  /** Motors brake the car besides the pads. */
  regen: boolean;
}

export const axleBrake = (spec: BrakeSpec, wheel: number): WheelBrake => (wheel === FL || wheel === FR ? spec.front : spec.rear);

/** Which circuit feeds a wheel (the slots of wheel-bus.ts). */
export function circuitOf(layout: CircuitLayout, wheel: number): CircuitIndex {
  if (layout === 'front-rear') return wheel === FL || wheel === FR ? 0 : 1;
  return wheel === FL || wheel === RR ? 0 : 1;
}

/** The types of a spec written with plain numbers. It converts nothing: the numbers are in the units of the fields. */
export const brakeSpec = (written: Plain<BrakeSpec>): BrakeSpec => written as unknown as BrakeSpec;

/** What cannot be built or computed: the path of the field and why. */
export interface SpecProblem {
  field: string;
  why: 'range' | 'order' | 'fit';
}

/**
 * What is impossible about a spec, an empty list for a sound one. It repairs nothing: the designer's resolve moves
 * values, this only says which cannot stand. Bounds are those of road cars, wide.
 * @source brakes/spec-limits
 */
export function specProblems(spec: BrakeSpec): SpecProblem[] {
  const out: SpecProblem[] = [];
  const range = (field: string, value: number, min: number, max: number): void => {
    if (!(value >= min && value <= max)) out.push({ field, why: 'range' });
  };
  const holds = (field: string, why: 'order' | 'fit', ok: boolean): void => {
    if (!ok) out.push({ field, why });
  };

  const disc = (at: string, d: DiscBrake): void => {
    range(`${at}.outerM`, d.outerM, 0.18, 0.45);
    range(`${at}.innerM`, d.innerM, 0.08, 0.35);
    holds(`${at}.innerM`, 'order', d.innerM < d.outerM);
    range(`${at}.thicknessM`, d.thicknessM, 0.006, 0.045);
    range(`${at}.cheekM`, d.cheekM, 0.003, 0.02);
    range(`${at}.vanes`, d.vanes, 0, 120);
    // A vented disc leaves a channel between its cheeks, a solid one is all cheek.
    holds(`${at}.cheekM`, 'fit', d.vanes > 0 ? 2 * d.cheekM < d.thicknessM : Math.abs(2 * d.cheekM - d.thicknessM) < 1e-9);
    range(`${at}.calliper.pistonsM`, d.calliper.pistonsM.length, 1, 4);
    d.calliper.pistonsM.forEach((bore, i) => range(`${at}.calliper.pistonsM.${i}`, bore, 0.02, 0.08));
    holds(`${at}.effectiveRadiusM`, 'fit', d.effectiveRadiusM > d.innerM / 2 && d.effectiveRadiusM < d.outerM / 2);
    // A pad reaches round no more than a third of the ring, and its pistons press on the pad.
    const ring = (Math.PI * (d.outerM ** 2 - d.innerM ** 2)) / 4;
    holds(`${at}.padAreaM2`, 'fit', d.padAreaM2 > 0 && d.padAreaM2 < ring / 3);
    holds(`${at}.calliper.pistonsM`, 'fit', d.calliper.pistonsM.reduce((sum, bore) => sum + (Math.PI * bore ** 2) / 4, 0) < d.padAreaM2);
  };
  const shoes = (at: string, s: Shoes): void => {
    range(`${at}.radiusM`, s.radiusM, 0.06, 0.2);
    range(`${at}.widthM`, s.widthM, 0.015, 0.1);
    const [from, to] = s.arcDeg;
    holds(`${at}.arcDeg`, 'order', from >= 0 && from < to && to <= 180);
    holds(`${at}.pivotM`, 'fit', s.pivotM > 0 && s.pivotM < s.radiusM);
    holds(`${at}.armM`, 'fit', s.armM > s.pivotM && s.armM < s.pivotM + s.radiusM);
  };
  const axle = (at: string, b: WheelBrake): void => {
    if (b.kind === 'disc') return disc(at, b);
    shoes(at, b);
    range(`${at}.cylinderM`, b.cylinderM, 0.012, 0.035);
  };
  const pull = (at: string, p: ParkingPull): void => {
    range(`${at}.forceN`, p.forceN, 0, p.by === 'hand' ? 400 : 5000);
    range(`${at}.ratio`, p.ratio, 0.2, 40);
  };

  axle('front', spec.front);
  axle('rear', spec.rear);
  range('master.boreM', spec.master.boreM, 0.014, 0.035);
  range('master.strokeM', spec.master.strokeM, 0.008, 0.03);
  range('pedalRatio', spec.pedalRatio, 2, 8);

  const b = spec.booster;
  if (b.kind === 'vacuum' || b.kind === 'line-vacuum' || b.kind === 'electromechanical') range('booster.gain', b.gain, 1, 12);
  if (b.kind === 'vacuum') range('booster.kneeN', b.kneeN, 0, 3000);
  if (b.kind === 'line-vacuum') range('booster.kneePa', b.kneePa, 0, 1e7);
  if (b.kind === 'electromechanical') range('booster.assistMaxN', b.assistMaxN, 0, 10_000);
  if (b.kind === 'by-wire') {
    range('booster.paPerN', b.paPerN, 1e3, 2e5);
    range('booster.maxPa', b.maxPa, 5e6, 2.5e7);
    range('booster.simulatorNPerM', b.simulatorNPerM, 500, 50_000);
  }
  if (spec.rearLimiter) {
    range('rearLimiter.kneePa', spec.rearLimiter.kneePa, 0, 2e7);
    range('rearLimiter.slope', spec.rearLimiter.slope, 0, 1);
  }

  const parking = spec.parking;
  if (parking.kind === 'drum-in-disc') {
    shoes('parking.shoes', parking.shoes);
    pull('parking.pull', parking.pull);
    // The drum is the inside of the disc's hat.
    holds('parking.shoes.radiusM', 'fit', spec.rear.kind === 'disc' && 2 * parking.shoes.radiusM < spec.rear.innerM);
  } else if (parking.kind === 'cable-drum') {
    pull('parking.pull', parking.pull);
    holds('parking.kind', 'fit', spec.rear.kind === 'drum');
  } else {
    range('parking.clampN', parking.clampN, 1000, 40_000);
    holds('parking.kind', 'fit', spec.rear.kind === 'disc');
  }
  range('fluid.water', spec.fluid.water, 0, 0.1);
  return out;
}
