// What the visitor sets in the scene of the self-servo effect, and what follows from it: which brake, which way the
// wheel turns, the friction of the linings, what presses them, and the slope the parking brake holds. Pure: the address
// carries it as the field `servo` of the key `b` (setup.ts), and the tests move every control of it.

import { clampArea, COLD_MU, discTorque, shoeCStar, shoesTorque, shoeTerms } from '../../brakes/friction.ts';
import { SERVO_KINDS, ServoBrakes, type ServoKind, type ServoPoint } from '../../brakes/servo.ts';
import { slopeHold, type SlopeHold } from '../../brakes/slope.ts';
import type { BrakeCar } from '../../brakes/balance.ts';
import type { BrakeSpec, DiscBrake, DrumBrake, ParkingBrake, Shoes } from '../../brakes/spec.ts';
import { M, N, PA_PER_BAR, Pa, type Nm } from '../../brakes/units.ts';
import { readChanges, writeChanges } from './setup.ts';

export type ServoBy = 'pedal' | 'hand';

export interface ServoSetup {
  kind: ServoKind;
  /** The wheel turns backwards, or the car stands with its nose up and would roll that way. */
  back: boolean;
  by: ServoBy;
  /** Friction of the lining or the pad. */
  mu: number;
  /** The lining grips GRAB better than `mu` says. */
  grab: boolean;
  bar: number;
  /** On the parking lever, N. */
  handN: number;
  /** The slope in percent: how many metres it climbs on a hundred. */
  gradePct: number;
  /** The shoes' pivot from the drum's centre, mm. */
  pivotMm: number;
}

/** What the button adds to the friction: from 0.35 to 0.40, the step of docs/research/brakes.md, 3. */
export const GRAB_PCT = 14;
export const GRAB = GRAB_PCT / 100;

export type ServoNumber = 'mu' | 'bar' | 'handN' | 'gradePct' | 'pivotMm';
export const SERVO_RANGES: Readonly<Record<ServoNumber, { min: number; max: number; step: number }>> = {
  mu: { min: 0.2, max: 0.5, step: 0.01 },
  bar: { min: 5, max: 40, step: 1 },
  handN: { min: 50, max: 400, step: 10 },
  gradePct: { min: 5, max: 40, step: 1 },
  pivotMm: { min: 60, max: 95, step: 5 },
};
const NUMBERS = Object.keys(SERVO_RANGES) as ServoNumber[];

/** The pressure at which a leading shoe's arrows have their full size [illustration]. */
export const SHOWN_BAR = 20;

/** What the scene is built from: the rear drum of the page's car with its lever, and a disc of another to compare. */
export interface ServoRig {
  readonly drum: DrumBrake;
  readonly parking: Extract<ParkingBrake, { kind: 'cable-drum' }>;
  readonly disc: DiscBrake;
}

export function servoRig(own: BrakeSpec, other: BrakeSpec): ServoRig {
  const { rear, parking } = own;
  const { front } = other;
  if (rear.kind !== 'drum' || parking.kind !== 'cable-drum' || front.kind !== 'disc') throw new Error('the servo scene needs a rear drum with a parking cable, and a disc');
  return { drum: rear, parking, disc: front };
}

/** A hand's calm pull on the parking lever, N [our choice]: FMVSS 135, S7.12 allows 400 on its slope of 20 %. */
const CALM_PULL_N = 300;

/** As the page opens: the car's own rear drum, forwards, by the pedal; for the lever, the standard's slope. */
export const servoFactory = ({ drum }: ServoRig): ServoSetup => ({
  kind: drum.layout,
  back: false,
  by: 'pedal',
  mu: COLD_MU[drum.lining],
  grab: false,
  bar: SHOWN_BAR,
  handN: CALM_PULL_N,
  gradePct: 20,
  pivotMm: Math.round(drum.pivotM * 1000),
});

/** A setup from anywhere, a link included, with only what the scene can show. */
export function clampServo(asked: Readonly<Record<string, unknown>>, factory: ServoSetup): ServoSetup {
  const out = { ...factory };
  for (const key of NUMBERS) {
    const value = asked[key];
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = Math.min(SERVO_RANGES[key].max, Math.max(SERVO_RANGES[key].min, value));
  }
  for (const key of ['back', 'grab'] as const) if (typeof asked[key] === 'boolean') out[key] = asked[key];
  if (SERVO_KINDS.includes(asked.kind as ServoKind)) out.kind = asked.kind as ServoKind;
  if (asked.by === 'pedal' || asked.by === 'hand') out.by = asked.by;
  return out;
}

export function servoFromQuery(b: string | undefined, factory: ServoSetup): ServoSetup {
  const { servo } = readChanges(b);
  return clampServo(typeof servo === 'object' && servo !== null ? (servo as Record<string, unknown>) : {}, factory);
}

/** The key `b` for a setup, the other scenes' fields kept. */
export function servoQuery(b: string | undefined, setup: ServoSetup, factory: ServoSetup): string | null {
  const change = Object.fromEntries(Object.entries(setup).filter(([key, value]) => factory[key as keyof ServoSetup] !== value));
  const none: { servo?: object } = {};
  return writeChanges(b, Object.keys(change).length > 0 ? { servo: change } : none, none, ['servo']);
}

/** The shoes with the pivot where the visitor put it; the cylinder stays where it is, so the shoe gets shorter or longer. */
export function shoesOf(drum: Shoes, pivotMm: number): Shoes {
  const pivotM = pivotMm / 1000;
  return { ...drum, pivotM: M(pivotM), armM: M(drum.armM - drum.pivotM + pivotM) };
}

/** The friction the linings have now. */
export const muOf = ({ mu, grab }: ServoSetup): number => (grab ? mu * (1 + GRAB) : mu);

/** The force on the end of each shoe, the same on each pad of the disc: from the drum's cylinder, or from the lever. */
export function pushOf({ drum, parking }: ServoRig, { by, bar, handN }: ServoSetup): N {
  if (by === 'hand') return N(handN * parking.pull.ratio);
  return N((bar * PA_PER_BAR * Math.PI * drum.cylinderM ** 2) / 4);
}

/**
 * The force at which the model draws its arrows full size: the one the scene opens with, by the pedal and by the lever
 * each its own. The model sizes them by a leading shoe on the pivot it is built with, so a shoe that a nearer pivot
 * makes stronger is asked for less force: one newton then has one length wherever the pivot stands, and it can be seen
 * to gain by it.
 */
export function arrowForce(rig: ServoRig, { by, pivotMm }: ServoSetup, factory: ServoSetup): N {
  const leading = (mm: number): number => shoeCStar(shoeTerms(shoesOf(rig.drum, mm)).pivot, factory.mu, true);
  return N((pushOf(rig, { ...factory, by }) * leading(factory.pivotMm)) / leading(pivotMm));
}

/** The pressure at which the disc's own pistons press a pad with that force. */
export function discPressure(disc: DiscBrake, force: N): Pa {
  return Pa(force / clampArea(disc.calliper));
}

/** Torque of one wheel at a force on its shoes or pads. */
export function servoTorque(rig: ServoRig, setup: ServoSetup, force: N): Nm {
  const mu = muOf(setup);
  if (setup.kind === 'disc') return discTorque(rig.disc, discPressure(rig.disc, force), mu);
  return shoesTorque(shoeTerms({ ...shoesOf(rig.drum, setup.pivotMm), layout: setup.kind }), force, mu, !setup.back);
}

/** Everything the scene says for a setup. */
export interface ServoResult {
  brakes: ServoBrakes;
  now: ServoPoint;
  pushN: N;
  lockMu: number;
  hold: SlopeHold;
}

export function servoResult(rig: ServoRig, setup: ServoSetup, car: BrakeCar, tyreMu: number, wheelRadius: M): ServoResult {
  const brakes = new ServoBrakes(shoesOf(rig.drum, setup.pivotMm));
  const pushN = pushOf(rig, setup);
  return {
    brakes,
    now: brakes.at(setup.kind, muOf(setup), !setup.back),
    pushN,
    lockMu: brakes.lockMu(setup.kind, !setup.back),
    hold: slopeHold(car, tyreMu, wheelRadius, servoTorque(rig, setup, pushN), setup.gradePct / 100, !setup.back),
  };
}
