// From the foot to the pressure at each wheel: the pedal's lever, the booster, the tandem master cylinder with its two
// circuits, the rear limiter, and what a broken line or air in one does to them.
//
// Force gives the pressure [derived]. The pushrod gets i·F, the booster makes B(i·F) of it, and both circuits stand
// under p = B/A of the master cylinder, since its pistons stand one behind the other. The booster's law, for a vacuum
// or a motor on the pushrod with its gain G and its knee F_k:
//   B(F) = G·F up to F_k,   F + (G − 1)·F_k above it:
// the diaphragm has the whole vacuum on it, or the motor gives all it has, and from there on only the foot adds.
//
// Volume limits it. A wheel takes fluid to close the gap of its pads and to stretch the calliper, the hoses and the
// fluid itself; air takes far more, and gives it all at a low pressure (isothermal, p₀ the atmosphere's):
//   V(p) = V_gap + k·p + V_air·p/(p₀ + p).
// A piston of the master cylinder that has used up its stroke stands on the bottom of the bore: its circuit keeps the
// pressure its volume gives, the rest of the force goes past it, and the other circuit gets p = B/A as before. A
// broken circuit is the same with no pressure at all. So the pedal's travel is the sum of both pistons' strokes.
//
// Behind a rear limiter the rear brakes stand under its pressure, so they take the volume of that and no more.
//
// The gap closes by the volume at once, so below the first contact the pressure reads a little high; the return
// springs and the seals' friction (a few bar) are left out.
//
// Hydraulics.solve writes into the object it is given and allocates nothing: the frame and the worklet call it.

import { RL, WHEELS } from '../vehicle/wheel-bus.ts';
import { clampArea, WheelFriction } from './friction.ts';
import { axleBrake, circuitOf, type Booster, type BrakeSpec, type CircuitIndex, type RearLimiter, type WheelBrake } from './spec.ts';
import { M, M2, M3, N, Pa } from './units.ts';

/** The atmosphere, Pa absolute: what the air in a line stands under before the foot comes. @source brakes/line-volume */
export const ATMOSPHERE = Pa(101_325);
/** Bulk modulus of the fluid [estimate, 1.5–2 GPa in the research]. @source brakes/line-stiffness */
export const FLUID_BULK = Pa(1.7e9);
/** Fluid between the master cylinder and one wheel's pistons, those included [estimate]. @source brakes/line-stiffness */
export const FLUID_PER_WHEEL = M3(40e-6);
/** What the hoses of one wheel swell, m³/Pa [estimate: 0.1 cm³ at 100 bar]. @source brakes/line-stiffness */
export const HOSE_SWELL = 1e-14;
/** Gap between each pad and the disc with the foot off [estimate]. @source brakes/line-stiffness */
export const PAD_GAP = M(0.00012);
/** Travel of each wheel cylinder piston until the shoes touch, with the adjuster in order [estimate]. @source brakes/line-stiffness */
export const SHOE_TRAVEL = M(0.0008);
/** How stiff the calliper with its pads and the drum with its shoes are, N/m of the piston's travel [estimates; a fixed calliper is about twice as stiff]. @source brakes/line-stiffness */
export const STIFFNESS = { floating: 8e7, fixed: 1.6e8, drum: 2.5e7 } as const;

/** Input force at which the booster gives all it has; Infinity without one. @source brakes/booster-law */
export function boosterKnee(booster: Booster): N {
  if (booster.kind === 'vacuum') return booster.kneeN;
  if (booster.kind === 'electromechanical' && booster.gain > 1) return (booster.assistMaxN / (booster.gain - 1)) as N;
  return Infinity as N;
}

/** The law of every servo: `gain` times the input up to the knee, the input and a constant above it. @source brakes/booster-law */
const servo = (x: number, gain: number, knee: number): number => (x <= knee ? gain * x : x + (gain - 1) * knee);
/** The way back through a servo's law: its input from its output. @source brakes/booster-law */
export const servoInput = (y: number, gain: number, knee: number): number => (y <= gain * knee ? y / gain : y - (gain - 1) * knee);

/** Pressure at a rear wheel behind the limiter. @source brakes/rear-limiter */
export const limitRear = (pressure: Pa, limiter: RearLimiter | null): Pa =>
  (!limiter || pressure <= limiter.kneePa ? pressure : limiter.kneePa + limiter.slope * (pressure - limiter.kneePa)) as Pa;

/** Travel of each piston until its pad or shoe touches. */
const gapOf = (brake: WheelBrake): M => (brake.kind === 'disc' ? PAD_GAP : SHOE_TRAVEL);
const stiffnessOf = (brake: WheelBrake): number => (brake.kind === 'disc' ? STIFFNESS[brake.calliper.kind] : STIFFNESS.drum);

/** What a wheel's brake and its line take: the volume that closes the gap, and m³ more per pascal. @source brakes/line-volume */
export function wheelVolume(brake: WheelBrake): { gapM3: M3; perPa: number } {
  const area = brake.kind === 'disc' ? clampArea(brake.calliper) : M2((Math.PI * brake.cylinderM ** 2) / 4);
  // Both gaps are closed with the area of one side: a fixed calliper has it on each side, the pistons of a floating
  // one travel both gaps, a drum has a piston for each shoe. The force p·A stretches the bracket by p·A/k in all, and
  // the pistons, of one side or of both together, follow it; a drum's two pistons each push a shoe that gives by p·A/k.
  const stretch = ((brake.kind === 'disc' ? 1 : 2) * area * area) / stiffnessOf(brake);
  return {
    gapM3: M3(2 * area * gapOf(brake)),
    perPa: stretch + HOSE_SWELL + FLUID_PER_WHEEL / FLUID_BULK,
  };
}

/** What is wrong with the brakes: a visitor's switches, and later the vapour of a boiled fluid. */
export interface HydraulicFaults {
  /** The booster gives nothing: no vacuum, no current. A by-wire pedal then has the straight way to the wheels. */
  boosterFailed: boolean;
  /** Per circuit: a broken line, and gas in it at the atmosphere's pressure, m³. */
  broken: [boolean, boolean];
  airM3: [M3, M3];
}

export const noFaults = (): HydraulicFaults => ({ boosterFailed: false, broken: [false, false], airM3: [M3(0), M3(0)] });

export interface HydraulicState {
  /** Pressure at each wheel, Pa, in the order of wheel-bus.ts. */
  pressure: Float64Array;
  /** Pressure in each circuit, Pa, ahead of the rear limiter. */
  circuit: Float64Array;
  /** Stroke of each piston of the master cylinder, m. By wire, where the pump moves the fluid, half the simulator's each. */
  stroke: Float64Array;
  pushrodN: N;
  /** On the master cylinder's piston, behind a booster on the pushrod. */
  masterN: N;
  /** Travel of the foot; of a by-wire pedal, that of its simulator. */
  pedalTravelM: M;
  /** Both pistons stand at the end of their strokes: the foot presses, and nothing comes. */
  floored: boolean;
  /** The booster gives all it has. */
  saturated: boolean;
}

export const newHydraulicState = (): HydraulicState => ({
  pressure: new Float64Array(WHEELS),
  circuit: new Float64Array(2),
  stroke: new Float64Array(2),
  pushrodN: N(0),
  masterN: N(0),
  pedalTravelM: M(0),
  floored: false,
  saturated: false,
});

/** The pressure at which k·p + air·p/(p₀ + p) is a volume. @source brakes/line-volume */
function pressureOf(volume: number, k: number, air: number): Pa {
  const b = k * ATMOSPHERE + air - volume;
  return ((-b + Math.sqrt(b * b + 4 * k * volume * ATMOSPHERE)) / (2 * k)) as Pa;
}

const HEALTHY: Readonly<HydraulicFaults> = noFaults();

export class Hydraulics {
  readonly spec: BrakeSpec;
  readonly masterArea: M2;
  /** Of each circuit: its volume to close the gaps, m³, and m³ more per pascal. */
  private readonly gap = new Float64Array(2);
  private readonly perPa = new Float64Array(2);
  /** The share of `perPa` that the rear limiter keeps back above its knee, m³/Pa. */
  private readonly limited = new Float64Array(2);
  private readonly circuitOfWheel: readonly CircuitIndex[];

  constructor(spec: BrakeSpec) {
    this.spec = spec;
    this.masterArea = M2((Math.PI * spec.master.boreM ** 2) / 4);
    this.circuitOfWheel = Array.from({ length: WHEELS }, (_, w) => circuitOf(spec.circuits, w));
    for (let w = 0; w < WHEELS; w++) {
      const c = this.circuitOfWheel[w]!;
      const v = wheelVolume(axleBrake(spec, w));
      this.gap[c]! += v.gapM3;
      this.perPa[c]! += v.perPa;
      if (w >= RL && spec.rearLimiter) this.limited[c]! += v.perPa * (1 - spec.rearLimiter.slope);
    }
  }

  /** Volume a sound circuit takes at a pressure, with gas in it. */
  volumeAt(circuit: CircuitIndex, pressure: Pa, air: M3): M3 {
    if (!(pressure > 0)) return 0 as M3;
    const { rearLimiter } = this.spec;
    const above = rearLimiter ? Math.max(0, pressure - rearLimiter.kneePa) : 0;
    return (this.gap[circuit]! + this.perPa[circuit]! * pressure - this.limited[circuit]! * above + (air * pressure) / (ATMOSPHERE + pressure)) as M3;
  }

  /** The most a circuit reaches when its piston is at the end of its stroke: V(p) = A·s solved for p. */
  strokePressure(circuit: CircuitIndex, air: M3): Pa {
    const left = this.masterArea * this.spec.master.strokeM - this.gap[circuit]!;
    if (left <= 0) return 0 as Pa;
    const { rearLimiter } = this.spec;
    const p = pressureOf(left, this.perPa[circuit]!, air);
    if (!rearLimiter || p <= rearLimiter.kneePa) return p;
    // Past the limiter's knee the volume follows another straight line, k·p less limited·(p − knee).
    const limited = this.limited[circuit]!;
    return pressureOf(left - limited * rearLimiter.kneePa, this.perPa[circuit]! - limited, air);
  }

  /** The pressures a foot makes. */
  solve(pedal: N, out: HydraulicState, faults: Readonly<HydraulicFaults> = HEALTHY): HydraulicState {
    const { booster, pedalRatio, master, rearLimiter } = this.spec;
    const foot = Math.max(0, pedal);
    const works = !faults.boosterFailed;
    const byWire = booster.kind === 'by-wire' && works ? booster : null;
    const pushrod = foot * pedalRatio;
    out.pushrodN = pushrod as N;
    out.saturated = false;

    let force = pushrod;
    if (works && (booster.kind === 'vacuum' || booster.kind === 'electromechanical')) {
      const knee = boosterKnee(booster);
      force = servo(pushrod, booster.gain, knee);
      out.saturated = pushrod > knee;
    }
    out.masterN = force as N;

    let floored = foot > 0;
    for (let c = 0 as CircuitIndex; c < 2; c++) {
      let p = force / this.masterArea;
      if (byWire) {
        // The pump holds the pressure asked for; the accumulator's volume is not the foot's.
        p = Math.min(foot * byWire.paPerN, byWire.maxPa);
        out.saturated = foot * byWire.paPerN > byWire.maxPa;
      } else if (works && booster.kind === 'line-vacuum' && booster.circuit === c && !faults.broken[c]) {
        out.saturated = p > booster.kneePa;
        p = servo(p, booster.gain, booster.kneePa);
      }
      if (faults.broken[c]) {
        out.circuit[c] = 0;
        out.stroke[c] = foot > 0 ? master.strokeM : 0;
        continue;
      }
      const air = faults.airM3[c]!;
      const most = byWire ? Infinity : this.strokePressure(c, air);
      const bottomed = p >= most;
      if (bottomed) p = most;
      else floored = false;
      out.circuit[c] = p;
      out.stroke[c] = bottomed && foot > 0 ? master.strokeM : this.volumeAt(c, p as Pa, air) / this.masterArea;
    }
    // A by-wire car that has lost one circuit still has its foot on the spring.
    out.floored = floored && !byWire;
    if (byWire) out.stroke.fill(foot / byWire.simulatorNPerM / pedalRatio / 2);
    out.pedalTravelM = ((out.stroke[0]! + out.stroke[1]!) * pedalRatio) as M;
    for (let w = 0; w < WHEELS; w++) {
      const p = out.circuit[this.circuitOfWheel[w]!]! as Pa;
      out.pressure[w] = w < RL ? p : limitRear(p, rearLimiter);
    }
    return out;
  }

  /**
   * The foot that makes a pressure in a circuit whose line is sound, whatever the stroke says; Infinity where no foot
   * does. The way back through solve.
   */
  pedalFor(pressure: Pa, circuit: CircuitIndex = 0, boosterFailed = false): N {
    const { booster, pedalRatio } = this.spec;
    if (!(pressure > 0)) return 0 as N;
    if (booster.kind === 'by-wire' && !boosterFailed) return (pressure > booster.maxPa ? Infinity : pressure / booster.paPerN) as N;
    let p: number = pressure;
    if (booster.kind === 'line-vacuum' && booster.circuit === circuit && !boosterFailed) p = servoInput(p, booster.gain, booster.kneePa);
    let force = p * this.masterArea;
    if ((booster.kind === 'vacuum' || booster.kind === 'electromechanical') && !boosterFailed) force = servoInput(force, booster.gain, boosterKnee(booster));
    return (force / pedalRatio) as N;
  }
}

/**
 * How far each pad or shoe piston of a wheel stands from its place with the foot off, for the drawing: the gap first,
 * then the share of the stretch. The bracket of a floating calliper slides by as much.
 */
export function pistonTravel(friction: WheelFriction, pressure: Pa): M {
  if (!(pressure > 0)) return 0 as M;
  const { brake, area } = friction;
  return (gapOf(brake) + (pressure * area) / ((brake.kind === 'disc' ? 2 : 1) * stiffnessOf(brake))) as M;
}
