// The experiments the heat model is held against, and the runs that repeat them: the Alpine Descent of Volvo, on which
// its constants were fitted, and the ten stops of auto motor und sport, which none of them has seen. The test
// (tests/brake-thermal.test.ts) and scripts/brake-table.ts read the same figures here.
//
// No DOM, no t().

import { G } from '../vehicle/constants.ts';
import type { DiscBrake } from './spec.ts';
import { HeatedBrake, type HeatFlows, type HeatOptions } from './thermal.ts';
import { Celsius, Kg, M, M2, Ms, RadS, S, W } from './units.ts';

/** A time and what was measured then. */
export type Reading = readonly [at: S, value: Celsius];
const readings = (rows: readonly (readonly [number, number])[]): readonly Reading[] => rows as unknown as readonly Reading[];

/**
 * Vdovin, Gustafsson, Sebben, 2018 (docs/research/brakes.md [8]): one front brake in a wind tunnel, 750 N at the wheel
 * at 10 m/s for 1410 s, then the car stands with its brakes on. The disc and the fluid read off figures 10 and 11;
 * shares and flows are of the paper's own simulation, figures 14, 15 and 17.
 * @source brakes/alpine-descent
 */
export const ALPINE_DESCENT = {
  speed: Ms(10),
  power: W(7500),
  stopsAt: S(1410),
  ends: S(3000),
  start: Celsius(25),
  air: Celsius(20),
  /** The size of the test car's tyre was not given either [estimate]. */
  wheelRadius: M(0.34),
  disc: readings([[100, 165], [250, 290], [500, 390], [1000, 460], [1410, 485], [2000, 235], [3000, 110]]),
  fluid: readings([[250, 26], [500, 38], [1000, 73], [1410, 98], [1750, 130], [2000, 143], [2350, 149], [3000, 140]]),
  vaneShare: 0.53,
  padShare: 0.065,
  /** What the same simulation gives with the channels stopped up, over the open ones at the end (figure 18). Not fitted. */
  blockedHotter: 106,
  /** At the end of the descent. */
  convection: W(3150),
  intoHub: W(2030),
  radiation: W(1020),
} as const;

/**
 * The disc of that car. The paper does not give it: the outside is that of a large car's, and the cheeks were fitted
 * with the constants, so that the ring's mass, 9.7 kg, makes the first minutes right.
 * @source brakes/disc-fit
 */
export const DESCENT_DISC: DiscBrake = {
  kind: 'disc',
  outerM: M(0.345),
  innerM: M(0.22),
  thicknessM: M(0.03),
  cheekM: M(0.0108),
  vanes: 48,
  face: 'plain',
  hat: 'one-piece',
  material: 'iron',
  calliper: { kind: 'floating', pistonsM: [M(0.06)] },
  padAreaM2: M2(0.0075),
  effectiveRadiusM: M(0.141),
  pad: 'street',
};

/** A car and how it is driven through a row of stops. */
export interface StopsRun {
  stops: number;
  from: Ms;
  mass: Kg;
  decelG: number;
  /** From standing back to `from`. */
  accelerates: S;
  /** Of the brake force. */
  frontShare: number;
  wheelRadius: M;
  /** Of the car's energy, what is left for the brakes after the air, the rolling and the slip of the tyres. */
  intoBrakes: number;
}

/**
 * Ten stops from 100 km/h with the car's hardest acceleration between them (auto motor und sport's test, told by the
 * patent US 6247560): a front-driven car of 1000 kg at the kerb and 1350 kg loaded, about 700 °C at the end, some 30 K
 * lost between two stops. The patent does not say how the car was loaded; the magazine loads it to its gross weight for
 * these ten (told in Zwischengas, read in a search excerpt), so the mass is the loaded one. It was chosen after a first
 * run at the kerb mass had ended near 505 °C, out of the band: the check is weaker for that, and brake-table.ts prints both.
 * The source gives neither the disc nor the car's pace; all but the masses and the speed is an estimate for its kind.
 * @source brakes/ten-stops-car, brakes/ten-stops
 */
export const TEN_STOPS: StopsRun = {
  stops: 10,
  from: Ms(100 / 3.6),
  mass: Kg(1350),
  decelG: 0.95,
  accelerates: S(12),
  frontShare: 0.78,
  wheelRadius: M(0.285),
  intoBrakes: 0.92,
};
/** The same car at the kerb, and what was measured on it. @source brakes/ten-stops */
export const TEN_STOPS_KERB = Kg(1000);
/** @source brakes/ten-stops */
export const TEN_STOPS_MEASURED = { ends: { min: Celsius(620), max: Celsius(740) }, lostBetween: 30 } as const;

/** @source brakes/ten-stops-car */
export const SMALL_CAR_DISC: DiscBrake = {
  kind: 'disc',
  outerM: M(0.256),
  innerM: M(0.156),
  thicknessM: M(0.02),
  cheekM: M(0.006),
  vanes: 36,
  face: 'plain',
  hat: 'one-piece',
  material: 'iron',
  calliper: { kind: 'floating', pistonsM: [M(0.052)] },
  padAreaM2: M2(0.0042),
  effectiveRadiusM: M(0.105),
  pad: 'street',
};

/** @source brakes/numerics */
const STEP = S(0.01);

/** Drives the descent and the wait after it; `see` gets the brake at every whole second. */
export function runDescent(disc: DiscBrake = DESCENT_DISC, see: (at: S, brake: HeatedBrake) => void = () => {}, options: HeatOptions = {}): HeatedBrake {
  const d = ALPINE_DESCENT;
  const brake = new HeatedBrake(disc, { air: d.air, start: d.start, ...options });
  const omega = RadS(d.speed / d.wheelRadius);
  // Nothing in it is faster than the wave through the cheek, so the scheme's own step will do.
  const parts = Math.ceil(1 / brake.stableStep);
  const dt = S(1 / parts);
  for (let at = 1; at <= d.ends; at++) {
    const rolls = at <= d.stopsAt;
    for (let i = 0; i < parts; i++) brake.step(rolls ? d.power : W(0), rolls ? omega : RadS(0), dt);
    see(S(at), brake);
  }
  return brake;
}

export interface StopTemps {
  /** The ring before and after each stop, and the face at its hottest. */
  before: Celsius;
  after: Celsius;
  face: Celsius;
}

/** One front brake through ten stops of a car. */
export function runTenStops(disc: DiscBrake = SMALL_CAR_DISC, car: Partial<StopsRun> = {}, options: HeatOptions = {}): StopTemps[] {
  const c = { ...TEN_STOPS, ...car };
  const brake = new HeatedBrake(disc, options);
  const out: StopTemps[] = [];
  const decel = c.decelG * G;
  const force = (c.mass * decel * c.frontShare * c.intoBrakes) / 2;
  for (let stop = 0; stop < c.stops; stop++) {
    if (stop > 0) for (let t = 0; t < c.accelerates; t += STEP) brake.step(W(0), RadS((c.from * t) / c.accelerates / c.wheelRadius), STEP);
    const before = brake.bulk;
    let face = brake.surface;
    for (let v: number = c.from; v > 0; v -= decel * STEP) {
      brake.step(W(force * v), RadS(v / c.wheelRadius), STEP);
      if (brake.surface > face) face = brake.surface;
    }
    out.push({ before, after: brake.bulk, face });
  }
  return out;
}

/** Share of the convection that the vanes carry. */
export function vaneShare(flows: HeatFlows): number {
  return flows.vanes / (flows.vanes + flows.inner + flows.outer + flows.rest);
}
