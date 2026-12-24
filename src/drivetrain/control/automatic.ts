// The planetary automatic's shift control (stage K12b; gearbox plan, shift control, automatic). It runs on the audio
// thread inside AutomaticLoad (src/vehicle/automatic-load.ts), and the shift-quality lab runs the same class offline:
// plain numbers, no allocation per step, no text.
//
// The shift map is derived from the engine's full-load curve, not typed in (shiftMap): at a floored pedal the upshift
// comes where the next gear already pulls as hard at the wheels, or at the rev limit less LIMIT_MARGIN_RPM; on a light
// pedal at LIGHT_RPM; between them the line rises with the pedal like the GM 6T40's map (research §9: pedal against
// speed, with hysteresis). The downshift line is the upshift line of the gear below, HYSTERESIS slower. A floored
// pedal thus downshifts by the map itself, several gears at once: that is the kickdown. On a climb D holds the gear it
// has when the next one, at this pedal, could not hold the speed at which the map would shift back down (grade-hold.ts):
// the map alone would hunt between the two for ever.
//
// The pedal reaches the engine through pedal-demand.ts, so its first travel adds to the creep; the map reads the
// driver's pedal as it is.
//
// A shift swaps one element for another (the 8HP's adjacent gears and many skips differ by one; any other target is
// reached through the nearest gear that does). How it swaps follows the physics of research §8 (KAIST):
// - power-on upshift: fill (FILL_S), the torque phase (the oncoming element takes the torque while the speeds are still
//   the old gear's; the offgoing one lets go exactly when its torque crosses zero), the inertia phase (the oncoming
//   element slips the input down to the new gear's speed in `inertiaS`, the engine's torque cut by what the input's
//   inertia gives back, EngineRequest.maxNm), then the oncoming clamp rises to full;
// - power-on downshift: fill, the inertia phase first (the offgoing element slips so the input rises to the new gear's
//   speed), then the torque phase;
// - power off: the offgoing element lets go and the oncoming one brings the input to its speed.
// Every clamp only rises or only falls within a shift, so the element torques never change the direction they change
// in (KAIST's limits); the oncoming element's clamp in the inertia phase starts from its feed-forward and only rises
// when the input falls behind its schedule.
//
// The selector: P (every element open, the parking pawl holds the driven wheels when the car stands), R, N, D, M
// (the gear held; the visitor shifts with + and −, a downshift that would pass the limit is refused, and the control
// still downshifts before the engine would lug). The lock-up clutch closes from LOCKUP_GEAR above LOCKUP_KMH (gearbox
// plan [estimate]) under its slip controller (lockup.ts), and is held shut through a shift. A traction control and the
// limited top speed take engine torque away through the same maxNm.

import type { CrankInput } from '../../engine/load.ts';
import type { MetresPerS, Radians } from '../../shared/units.ts';
import { WHEELS, type WheelBus } from '../../vehicle/wheel-bus.ts';
import { stribeckMu } from '../elements.ts';
import { LOCKED, type DrivetrainSolver } from '../solver.ts';
import type { EngineTorqueMap } from '../../engine/torque-map.ts';
import { roadLoadN, type RoadLoadCoeffs } from '../../vehicle/road-load.ts';
import { GradeHold } from './grade-hold.ts';
import { LockupControl } from './lockup.ts';
import { pedalThrottle, pedalTorque } from './pedal-demand.ts';

const RAD = Math.PI / 30;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

// ---- The shift map ----

/** Pedal positions the map is given at, 0…1. @source gearboxes/shift-map */
export const MAP_PEDALS: readonly number[] = [0, 0.3, 0.45, 0.6, 0.75, 0.9, 1];
/** A floored pedal upshifts this far under the rev limit, rpm (gearbox plan). @source gearboxes/shift-map */
export const LIMIT_MARGIN_RPM = 200;
/** The light-pedal upshift: at pedal 0 and at LIGHT_PEDAL, rpm (gearbox plan: 1500–2000). @source gearboxes/shift-map */
export const LIGHT_RPM: readonly [number, number] = [1500, 2000];
/** @source gearboxes/shift-map */
const LIGHT_PEDAL = 0.3;
/** The engine after a light upshift turns at least this share of idle [estimate: no lugging in the new gear]. @source gearboxes/shift-map */
const AFTER_SHIFT_IDLE = 1.15;
/** The downshift line lies this share of speed under the upshift line of the gear below (gearbox plan). @source gearboxes/shift-map */
export const HYSTERESIS = 0.15;

export interface ShiftMapInput {
  /** Forward gears, first first: ratio and the efficiency of their power path. */
  ratios: readonly number[];
  efficiencies: readonly number[];
  finalDrive: number;
  /** Rolling radius of the driven tyres, m. */
  radiusM: number;
  idleRpm: number;
  limitRpm: number;
  /** The engine's full-load torque at a speed, N·m. */
  fullLoadNm: (rpm: number) => number;
}

export interface ShiftMap {
  pedals: number[];
  /** Road speed of the upshift from gear g to g + 1 at each pedal of `pedals`, m/s: up[g][k]. */
  up: number[][];
  /** Road speed under which gear g + 1 shifts down to g, m/s: down[g][k]. */
  down: number[][];
  /** Engine speed of the full-pedal upshift of each gear, rpm, and whether the next gear's pull set it. */
  fullRpm: number[];
  crossover: boolean[];
}

/** Road speed, m/s, at an engine speed in a gear. */
const speedAt = (rpm: number, ratio: number, m: ShiftMapInput): number => (rpm * RAD * m.radiusM) / (ratio * m.finalDrive);

/** The shift map of a car: see the header. @source gearboxes/shift-map */
export function shiftMap(m: ShiftMapInput): ShiftMap {
  const n = m.ratios.length;
  const up: number[][] = [];
  const down: number[][] = [];
  const fullRpm: number[] = [];
  const crossover: boolean[] = [];
  const force = (g: number, v: number): number => {
    const rpm = (v * m.ratios[g]! * m.finalDrive) / (m.radiusM * RAD);
    return (m.fullLoadNm(rpm) * m.ratios[g]! * m.efficiencies[g]! * m.finalDrive) / m.radiusM;
  };
  for (let g = 0; g < n - 1; g++) {
    const top = speedAt(m.limitRpm - LIMIT_MARGIN_RPM, m.ratios[g]!, m);
    // Below the speed where the next gear turns the engine at idle the next gear cannot pull at all.
    let full = top;
    let crossed = false;
    for (let v = speedAt(m.idleRpm, m.ratios[g + 1]!, m); v < top; v += 0.1) {
      if (force(g + 1, v) >= force(g, v)) {
        full = v;
        crossed = true;
        break;
      }
    }
    const fullAt = (full * m.ratios[g]! * m.finalDrive) / (m.radiusM * RAD);
    const lightMin = (AFTER_SHIFT_IDLE * m.idleRpm * m.ratios[g]!) / m.ratios[g + 1]!;
    const row = MAP_PEDALS.map((p) => {
      const light = LIGHT_RPM[0] + ((LIGHT_RPM[1] - LIGHT_RPM[0]) * Math.min(p, LIGHT_PEDAL)) / LIGHT_PEDAL;
      const rise = p <= LIGHT_PEDAL ? 0 : ((p - LIGHT_PEDAL) / (1 - LIGHT_PEDAL)) ** 2;
      const rpm = Math.min(fullAt, Math.max(lightMin, light + (fullAt - Math.max(light, lightMin)) * rise));
      return speedAt(rpm, m.ratios[g]!, m);
    });
    up.push(row);
    down.push(row.map((v) => (1 - HYSTERESIS) * v));
    fullRpm.push(fullAt);
    crossover.push(crossed);
  }
  return { pedals: [...MAP_PEDALS], up, down, fullRpm, crossover };
}

/** A line of the map at a pedal, linear between the given pedals. */
export function mapAt(map: ShiftMap, line: readonly number[], pedal: number): number {
  const ps = map.pedals;
  const p = clamp(pedal, 0, 1);
  let k = 0;
  while (k < ps.length - 2 && p > ps[k + 1]!) k++;
  const f = (p - ps[k]!) / (ps[k + 1]! - ps[k]!);
  return line[k]! + (line[k + 1]! - line[k]!) * f;
}

// ---- The control ----

export interface AutomaticGear {
  name: string;
  /** Input over output speed, negative for reverse. */
  ratio: number;
  /** Core element indices of the elements closed in this gear. */
  elements: number[];
  /** Static torque each of `elements` holds per N·m on the gearbox input, same order. */
  hold: number[];
}

/** Plain data, built on the main thread from the derived gearbox (automatic-car.ts). */
export interface AutomaticSpec {
  kind: 'automatic';
  /** Forward gears, first first, and reverse. */
  gears: AutomaticGear[];
  reverse: AutomaticGear;
  /** Every clutch and brake of the box, core element indices. */
  elements: number[];
  lockup: number;
  /** Core member indices: the converter's pump and turbine, the gearbox input and output. */
  pump: number;
  turbine: number;
  input: number;
  output: number;
  finalDrive: number;
  /** Rolling radius of the driven tyres, m: the map reads road speed from the output shaft. */
  radiusM: number;
  map: ShiftMap;
  /** The engine's torque map: the throttle for the pedal, and what the next gear could pull with. */
  torque: EngineTorqueMap;
  /** The car's mass with its driver, kg, and its road load on the level: what it pulls against beyond them is a grade. */
  massKg: number;
  roadLoad: RoadLoadCoeffs;
  idleRpm: number;
  limitRpm: number;
  peakNm: number;
  /**
   * Inertia whose speed the input's change carries in a shift from gear a to gear b (single swaps), kg·m², at
   * a·G + b: the turbine and the box's members with the output held and the elements of the swap's slipping side
   * open; NaN for a pair that is no single swap.
   */
  pairInertia: number[];
  /**
   * The box's cross inertia of the same slipping state over the new gear's ratio, kg·m², at a·G + b (slipInertia in
   * automatic-car.ts): the input's slowing reaches the output as i_new·(pairInertia + pumpInertia while the lock-up
   * holds + pairCross)·|ω̇|, not as i_new·(pairInertia + …)·|ω̇|. NaN as pairInertia.
   */
  pairCross: number[];
  /** What turns with the pump while the lock-up holds: the pump with the cover and the engine, kg·m². */
  pumpInertia: number;
  /** Brake torque each wheel holds with the pedal floored, N·m, FL, FR, RL, RR. */
  brakeNm: number[];
  /** Wheel slots of the driven wheels. */
  driven: [number, number];
  /** The limited top speed, m/s; null for none. */
  vmaxCap: number | null;
}

/** How a shift is carried out: the car's defaults, and what the shift-quality lab changes [estimates, gearbox plan]. */
export interface ShiftTuning {
  /** The oncoming piston fills to its touch point, s (gearbox plan: 0.1 s). */
  fillS: number;
  /** The oncoming clamp rises to the torque it takes over in the torque phase over this time, s. */
  torqueS: number;
  /** The inertia phase's target duration, up and down, s (gearbox plan: 0.2 s up). */
  inertiaS: number;
  downInertiaS: number;
  /** Cut the engine's torque by what the input's inertia gives back in the inertia phase (KAIST). */
  reduce: boolean;
  /** When the offgoing element lets go in a power-on upshift: at its torque's zero, at once, or LATE_S after the zero. */
  release: 'zero' | 'early' | 'late';
  lateS: number;
}

/** @source gearboxes/shift-timing */
export const SHIFT_TUNING: ShiftTuning = { fillS: 0.1, torqueS: 0.12, inertiaS: 0.2, downInertiaS: 0.25, reduce: true, release: 'zero', lateS: 0.1 };

/** Selector positions; codes for the snapshot. */
export const SELECTOR = ['P', 'R', 'N', 'D', 'M'] as const;
export type Selector = (typeof SELECTOR)[number];

/** Phases of the shift, codes for the snapshot. */
export const SHIFT_PHASES = ['engaged', 'engage', 'fill', 'torque', 'inertia', 'finish', 'swap'] as const;
export type AutoPhase = (typeof SHIFT_PHASES)[number];
const ENGAGED = 0;
const ENGAGE = 1;
/** @source gearboxes/numerics */
const FILL = 2;
/** @source gearboxes/numerics */
const TORQUE = 3;
/** @source gearboxes/numerics */
const INERTIA = 4;
/** @source gearboxes/numerics */
const FINISH = 5;
/** @source gearboxes/numerics */
const SWAP = 6;

/** The lock-up closes from this gear (index; 2 is third) above this road speed (gearbox plan [estimate]). @source gearboxes/lockup-schedule */
export const LOCKUP_GEAR = 2;
/** @source gearboxes/lockup-schedule */
export const LOCKUP_KMH = 40;
/** A garage shift (N to D or R) closes the gear's elements over this time, s [estimate]. @source gearboxes/shift-timing */
export const ENGAGE_S = 0.4;
/** The oncoming clamp rises to full after the lock over this time, s [estimate]. @source gearboxes/shift-timing */
const FINISH_S = 0.1;
/** Power off: the offgoing element lets go and the oncoming one takes hold over this time, s [estimate]. @source gearboxes/shift-timing */
const SWAP_S = 0.1;
/** The downshift's torque phase, after the input has reached the new speed, s [estimate]. @source gearboxes/shift-timing */
const DOWN_TORQUE_S = 0.06;
/** A shift that has not ended after this long is finished at once [a guard]. @source gearboxes/shift-timing */
const SHIFT_TIMEOUT_S = 2;
/** Between two shifts at least this long unless the pedal is floored, s [estimate: no hunting]. @source gearboxes/shift-map */
const DWELL_S = 0.4;
/** A climb the control reckons with, as a share of the car's weight [estimate: 1.5 %]. @source gearboxes/grade-hold */
const GRADE_FROM = 0.015;
/** @source gearboxes/numerics */
const G_ACC = 9.81;
/** Input torque above which a shift counts as power-on, N·m [estimate]. @source gearboxes/shift-timing */
const POWER_ON_NM = 20;
/** The oncoming clamp of the torque phase aims this much past the torque it takes over [estimate]. @source gearboxes/shift-timing */
const TORQUE_MARGIN = 0.15;
/** Feedback gain on the inertia phase's schedule [estimate]. @source gearboxes/shift-timing */
const SCHEDULE_GAIN = 4;
/** The cut never takes more than this share of the engine's torque [estimate]. @source gearboxes/shift-timing */
const MAX_CUT_SHARE = 0.7;
/** A downshift that starts with the pedal past this is a kickdown, for the dash. @source gearboxes/shift-map */
export const KICKDOWN_PEDAL = 0.9;
/** The selector takes P and R only below this road speed, m/s. @source gearboxes/automatic-guards */
const STAND_SPEED = 1.5;
/** The parking pawl's hold on each driven wheel, N·m [a stop, not a figure]. @source gearboxes/automatic-guards */
const PAWL_NM = 50000;
/**
 * Traction control: driven-wheel slip it aims at (under the site tyre's peak near 0.12), the slip's speed floor, m/s, and its gains [estimates].
 * @source gearboxes/automatic-guards
 */
const TCS_SLIP = 0.1;
/** @source gearboxes/automatic-guards */
const TCS_FLOOR = 3;
/** @source gearboxes/automatic-guards */
const TCS_KI = 2;
/** @source gearboxes/automatic-guards */
const TCS_KP = 0.6;
/** The limiter takes the whole torque away over the last this many m/s under the cap [estimate]. @source gearboxes/automatic-guards */
const CAP_BAND = 0.2;

/**
 * A lock-up slipping less than this when a shift begins is held shut through it, rad/s [estimate: twice its target slip].
 * @source gearboxes/lockup-schedule
 */
const HELD_SLIP = 10;

/** @source gearboxes/numerics */
const SNAPSHOT = 29;

export class AutomaticControl {
  readonly spec: AutomaticSpec;
  tuning: ShiftTuning = { ...SHIFT_TUNING };
  selector: Selector = 'N';
  /** The gear in: an index into spec.gears, G for reverse, −1 none. */
  gear = -1;
  /** The gear the control is going to. */
  target = -1;
  phase: AutoPhase = 'engaged';
  /** Brake pedal 0…1, and the driver's pedal on the last step. */
  brake = 0;
  pedal = 0;
  /** Traction control and the top-speed limiter on. */
  traction = true;
  capOn = true;
  /** The lab holds the lock-up shut in every forward gear, without its slip. */
  lockupHold = false;
  /** The lock-up is asked for, and the downshift running is a kickdown. */
  lockupOn = false;
  kickdown = false;
  /** Torque the engine may give on the coming step, N·m; Infinity for no limit. */
  maxNm = Number.POSITIVE_INFINITY;
  /** Elements of the swap running, core indices, −1 none; the gears it runs between. */
  off = -1;
  on = -1;
  from = -1;
  readonly lockupControl = new LockupControl();
  readonly gradeHold = new GradeHold();
  /** The throttle asked of the engine for the driver's pedal, 0…1; null while the engine does not run. */
  throttle: number | null = null;
  private timer = 0;
  private dwell = 0;
  /** The offgoing element's torque sign when the torque phase began, and whether it has let go; the late wait left. */
  private sign0 = 0;
  private released = false;
  private late = 0;
  /** Input torque and the input's gap to the new gear's speed when the phase began, N·m and rad/s. */
  private tIn0 = 0;
  private gap0 = 0;
  /** The capacities the swap commands, N·m, and the cut of the engine's torque, N·m. */
  private cOn = 0;
  private cOff = 0;
  private cut = 0;
  /** The engine's torque before the inertia phase, N·m. */
  private te0 = 0;
  private tcs = 1;
  /** The lock-up was closed when the shift began, so it stays shut through it. */
  private heldLockup = false;
  private readonly G: number;

  constructor(spec: AutomaticSpec) {
    this.spec = spec;
    this.G = spec.gears.length;
  }

  /** The gear of an index (the reverse at G). */
  gearOf(i: number): AutomaticGear | null {
    return i < 0 ? null : i === this.G ? this.spec.reverse : this.spec.gears[i]!;
  }

  gearName(i: number): string {
    return this.gearOf(i)?.name ?? 'N';
  }

  /** The gear that holds: every one of its elements locked. 'N' otherwise. */
  gearIn(s: DrivetrainSolver): string {
    const g = this.gearOf(this.gear);
    if (!g || this.phase !== 'engaged') return 'N';
    for (const e of g.elements) if (s.state[e] !== LOCKED) return 'N';
    return g.name;
  }

  /** Road speed the output shaft stands for, m/s. */
  roadSpeed(s: DrivetrainSolver): number {
    return (s.memberSpeed(this.spec.output) * this.spec.radiusM) / this.spec.finalDrive;
  }

  /** Torque into the gearbox input, N·m: the turbine's fluid torque and what the lock-up clutch passes. */
  inputTorque(s: DrivetrainSolver): number {
    return s.converter.turbine - s.torque[this.spec.lockup]!;
  }

  /** The driver moves the selector; P and R only near standstill. */
  select(to: Selector, s: DrivetrainSolver): void {
    if (to === this.selector) return;
    const v = Math.abs(this.roadSpeed(s));
    if ((to === 'P' || to === 'R') && v > STAND_SPEED) return;
    if (this.selector === 'R' && (to === 'D' || to === 'M') && v > STAND_SPEED) return;
    // D and M share the gear: switching between them only changes who chooses it.
    const driving = (x: Selector) => x === 'D' || x === 'M';
    const keep = driving(to) && driving(this.selector);
    this.selector = to;
    if (keep) return;
    this.abort(s);
    if (to === 'R') this.engage(s, this.G);
    else if (driving(to)) this.engage(s, this.gearForSpeed(v, this.pedal));
    else this.engage(s, -1);
  }

  /** M: one gear up or down, if the engine allows it; in D it switches to M first, as the paddles do. */
  tap(direction: 1 | -1, s: DrivetrainSolver): void {
    if (this.selector === 'D') this.selector = 'M';
    if (this.selector !== 'M' || this.phase !== 'engaged' || this.gear < 0 || this.gear >= this.G) return;
    const to = this.gear + direction;
    if (to < 0 || to >= this.G) return;
    const rpm = (s.memberSpeed(this.spec.output) * this.spec.gears[to]!.ratio) / RAD;
    if (direction < 0 && rpm > this.spec.limitRpm - LIMIT_MARGIN_RPM) return;
    this.startShift(s, to, this.inputTorque(s));
  }

  /** The map's gear at this road speed and pedal, m/s. */
  private gearForSpeed(v: number, pedal: number): number {
    const map = this.spec.map;
    let g = 0;
    while (g < this.G - 1 && v > mapAt(map, map.up[g]!, pedal)) g++;
    return g;
  }

  /** Sets the elements, the lock-up, the brakes and the engine's limit for the coming step. */
  step(s: DrivetrainSolver, bus: WheelBus, input: CrankInput, dt: number): void {
    const sp = this.spec;
    this.pedal = input.pedal;
    const v = this.roadSpeed(s);
    const tIn = this.inputTorque(s);
    this.throttle = input.state === 'running' ? pedalThrottle(sp.torque, input.omega / RAD, input.pedal) : null;
    this.gradeHold.step(v, this.gear >= 0 && this.gear < this.G ? this.gearForce(this.gear, tIn) : 0, sp.massKg, dt);
    this.timer += dt;
    this.dwell = Math.max(0, this.dwell - dt);
    let cut = 0;

    switch (SHIFT_PHASES.indexOf(this.phase)) {
      case ENGAGED:
        if (this.selector === 'D' && this.gear >= 0 && this.gear < this.G) this.choose(s, v, input.pedal, tIn);
        else if (this.selector === 'M' && this.gear > 0 && this.gear < this.G && v < mapAt(sp.map, sp.map.down[this.gear - 1]!, 0)) this.startShift(s, this.gear - 1, tIn);
        break;
      case ENGAGE:
        this.stepEngage(s, dt);
        break;
      default:
        cut = this.stepShift(s, input, tIn, dt);
    }

    // The lock-up: asked for from LOCKUP_GEAR up, held shut through a shift.
    const driving = this.selector === 'D' || this.selector === 'M';
    const forward = this.gear >= 0 && this.gear < this.G;
    this.lockupOn = driving && forward && input.state === 'running' && (this.lockupHold || (this.gear >= LOCKUP_GEAR && v * 3.6 > LOCKUP_KMH));
    const slip = s.memberSpeed(sp.pump) - s.memberSpeed(sp.turbine);
    if (this.lockupOn && (this.lockupHold || (this.heldLockup && this.phase !== 'engaged'))) s.command[sp.lockup] = 1;
    else s.command[sp.lockup] = this.lockupControl.step(dt, this.lockupOn, slip);

    // The engine's limit: the shift's cut, the traction control, the top-speed limiter.
    let limit = Number.POSITIVE_INFINITY;
    if (cut > 0) limit = Math.max((1 - MAX_CUT_SHARE) * this.te0, this.te0 - cut);
    if (this.traction) {
      const [l, r] = sp.driven;
      const wheel = 0.5 * (bus.omega[l]! * bus.rEff[l]! + bus.omega[r]! * bus.rEff[r]!);
      const body = 0.5 * (bus.vx[l]! + bus.vx[r]!);
      const kappa = (wheel - body) / Math.max(Math.abs(body), TCS_FLOOR);
      // PI on the slip: the integral is the share of the peak torque the tyres take, the proportional part the quick
      // correction; it lets go (share 1) as soon as the tyres hold what the engine gives.
      const error = (TCS_SLIP - kappa) / TCS_SLIP;
      this.tcs = clamp(this.tcs + dt * TCS_KI * error, 0.05, 1);
      const share = this.tcs + TCS_KP * error;
      if (share < 1) limit = Math.min(limit, Math.max(0.05, share) * sp.peakNm);
    }
    if (this.capOn && sp.vmaxCap !== null) {
      // The limiter reads the undriven wheels, as the car's ECU reads its wheel-speed sensors: the driven ones slip.
      let sum = 0;
      for (let i = 0; i < WHEELS; i++) if (i !== sp.driven[0] && i !== sp.driven[1]) sum += 0.5 * bus.omega[i]! * bus.rEff[i]!;
      const room = (sp.vmaxCap - sum) / CAP_BAND;
      if (room < 1) limit = Math.min(limit, Math.max(0, room) * sp.peakNm);
    }
    this.maxNm = limit;

    for (let i = 0; i < WHEELS; i++) bus.brakeNm[i] = this.brake * sp.brakeNm[i]!;
    if (this.selector === 'P' && Math.abs(v) < STAND_SPEED) for (const i of sp.driven) bus.brakeNm[i]! += PAWL_NM;
  }

  /** D: the map's gear for this speed and pedal. */
  private choose(s: DrivetrainSolver, v: number, pedal: number, tIn: number): void {
    const map = this.spec.map;
    const g = this.gear;
    if (this.dwell > 0 && pedal < KICKDOWN_PEDAL) return;
    if (g < this.G - 1 && v > mapAt(map, map.up[g]!, pedal) && !this.wouldHunt(s, g, v, pedal)) {
      this.startShift(s, g + 1, tIn);
      return;
    }
    let k = g;
    while (k > 0 && v < mapAt(map, map.down[k - 1]!, pedal)) k--;
    // Never into a gear that would pass the limit.
    while (k < g && (s.memberSpeed(this.spec.output) * this.spec.gears[k]!.ratio) / RAD > this.spec.limitRpm - LIMIT_MARGIN_RPM) k++;
    if (k >= g) return;
    // A skip that is no single swap goes through the nearest gear that is.
    let to = g - 1;
    for (let j = k; j < g - 1; j++) {
      if (this.swapOf(g, j)) {
        to = j;
        break;
      }
    }
    this.kickdown = pedal >= KICKDOWN_PEDAL;
    this.startShift(s, to, tIn);
  }

  /** Drive force on the wheels of this torque on the box's input in a forward gear, N. */
  private gearForce(g: number, tIn: number): number {
    const sp = this.spec;
    return (tIn * sp.gears[g]!.ratio * sp.finalDrive) / sp.radiusM;
  }

  /**
   * An upshift from g the map would undo: this gear gathers speed against the present resistance at this pedal, and the
   * next one could not even hold the speed at which the map shifts back down. At the top of the revs the gear goes up
   * all the same: nothing is left to hold.
   * @source gearboxes/grade-hold
   */
  private wouldHunt(s: DrivetrainSolver, g: number, v: number, pedal: number): boolean {
    const sp = this.spec;
    const force = (gear: number, speed: number): number => {
      const rpm = (speed * sp.gears[gear]!.ratio * sp.finalDrive) / (sp.radiusM * RAD);
      return this.gearForce(gear, pedalTorque(sp.torque, Math.max(rpm, sp.idleRpm), pedal));
    };
    if ((s.memberSpeed(sp.output) * sp.gears[g]!.ratio) / RAD > sp.limitRpm - LIMIT_MARGIN_RPM) return false;
    const resist = this.gradeHold.resistN;
    if (resist - roadLoadN(sp.roadLoad, v as MetresPerS, 0 as Radians) < GRADE_FROM * sp.massKg * G_ACC) return false;
    return force(g, v) > resist && force(g + 1, mapAt(sp.map, sp.map.down[g]!, pedal)) < resist;
  }

  /** The element that opens and the one that closes between two gears, or null if more than one of each changes. */
  private swapOf(a: number, b: number): [number, number] | null {
    const ga = this.gearOf(a)!;
    const gb = this.gearOf(b)!;
    let off = -1;
    let on = -1;
    for (const e of ga.elements) {
      if (gb.elements.includes(e)) continue;
      if (off >= 0) return null;
      off = e;
    }
    for (const e of gb.elements) {
      if (ga.elements.includes(e)) continue;
      if (on >= 0) return null;
      on = e;
    }
    return off >= 0 && on >= 0 ? [off, on] : null;
  }

  /** Static torque element e holds per N·m on the input in gear i. */
  private holdOf(i: number, e: number): number {
    const g = this.gearOf(i)!;
    const k = g.elements.indexOf(e);
    return k < 0 ? 0 : g.hold[k]!;
  }

  /** Torque at full clamp of element e at its present slip, N·m. */
  private fullTorque(s: DrivetrainSolver, e: number): number {
    const E = s.core.elements;
    return Math.max(1e-6, stribeckMu(E.muStatic[e]!, E.muKinetic[e]!, E.stribeck[e]!, s.slip[e]!) * E.scale[e]!);
  }

  /** The input's gap to the speed gear `to` gives it, rad/s: positive while the input turns faster. */
  private gap(s: DrivetrainSolver, to: number): number {
    return s.memberSpeed(this.spec.input) - s.memberSpeed(this.spec.output) * this.gearOf(to)!.ratio;
  }

  /** Inertia the swap's input speed carries, kg·m²: the box's pair figure, with the pump and engine while the lock-up holds. */
  private swingInertia(s: DrivetrainSolver): number {
    const j = this.spec.pairInertia[this.from * (this.G + 1) + this.target]!;
    const locked = s.state[this.spec.lockup] === LOCKED;
    return (Number.isFinite(j) ? j : 0.05) + (locked ? this.spec.pumpInertia : 0);
  }

  /**
   * Inertia whose slowing in the inertia phase shows at the output, over i_new, kg·m²: swingInertia with the box's cross
   * term. The cut takes this much away, so the output keeps the torque phase's i_new·T_in; the rest of the swing the
   * oncoming element still has to take (inertiaCapacity).
   */
  private outputInertia(s: DrivetrainSolver): number {
    const c = this.spec.pairCross[this.from * (this.G + 1) + this.target]!;
    return Math.max(0, this.swingInertia(s) + (Number.isFinite(c) ? c : 0));
  }

  private startShift(s: DrivetrainSolver, to: number, tIn: number): void {
    const swap = this.swapOf(this.gear, to);
    if (!swap) {
      this.engage(s, to);
      return;
    }
    [this.off, this.on] = swap;
    const sp = this.spec;
    this.heldLockup = this.lockupOn && Math.abs(s.memberSpeed(sp.pump) - s.memberSpeed(sp.turbine)) < HELD_SLIP;
    this.from = this.gear;
    this.target = to;
    this.timer = 0;
    this.released = false;
    this.late = 0;
    this.cOn = 0;
    this.cOff = this.fullTorque(s, this.off);
    this.cut = 0;
    this.tIn0 = tIn;
    s.command[this.on] = 0;
    this.phase = 'fill';
  }

  /** Closes the elements of gear `to` (−1: none) over ENGAGE_S, opening the rest at once: N to D, R, the selector. */
  private engage(s: DrivetrainSolver, to: number): void {
    const g = this.gearOf(to);
    for (const e of this.spec.elements) if (!g?.elements.includes(e)) s.command[e] = 0;
    this.gear = to;
    this.target = to;
    this.off = -1;
    this.on = -1;
    this.timer = 0;
    this.kickdown = false;
    this.phase = g ? 'engage' : 'engaged';
  }

  private stepEngage(s: DrivetrainSolver, dt: number): void {
    const g = this.gearOf(this.gear);
    if (!g) {
      this.phase = 'engaged';
      return;
    }
    let done = true;
    for (const e of g.elements) {
      s.command[e] = Math.min(1, s.command[e]! + dt / ENGAGE_S);
      if (s.command[e]! < 1) done = false;
    }
    if (done) this.phase = 'engaged';
  }

  /** Abandons a shift: the gear it came from stays, clamps whole. */
  private abort(s: DrivetrainSolver): void {
    if (this.phase === 'engaged' || this.phase === 'engage') return;
    if (this.on >= 0) s.command[this.on] = 0;
    if (this.off >= 0) s.command[this.off] = 1;
    this.phase = 'engaged';
    this.target = this.gear;
  }

  /** One step of a swap; returns the cut of the engine's torque it asks for, N·m. @source gearboxes/shift-phases */
  private stepShift(s: DrivetrainSolver, input: CrankInput, tIn: number, dt: number): number {
    const t = this.tuning;
    const up = this.target > this.from;
    const on = this.on;
    const off = this.off;
    const mu = (e: number) => this.fullTorque(s, e);
    if (this.timer > SHIFT_TIMEOUT_S && this.phase !== 'finish') {
      s.command[off] = 0;
      s.command[on] = 1;
      this.enterFinish();
    }
    switch (SHIFT_PHASES.indexOf(this.phase)) {
      case FILL: {
        if (this.timer < t.fillS) return 0;
        this.timer = 0;
        this.tIn0 = tIn;
        const powerOn = tIn > POWER_ON_NM && input.state === 'running';
        this.gap0 = this.gap(s, this.target);
        if (powerOn && up) {
          this.sign0 = Math.sign(s.torque[off]!) || 1;
          if (t.release === 'early') this.letGo(s);
          this.phase = 'torque';
        } else if (powerOn) {
          this.te0 = input.engineNm;
          this.cOff = -1;
          this.phase = 'inertia';
        } else {
          this.phase = 'swap';
        }
        return 0;
      }
      case TORQUE: {
        if (up) {
          // The oncoming clamp rises toward the torque it takes over, and on past it while the offgoing still holds.
          const goal = (1 + TORQUE_MARGIN) * this.holdOf(this.target, on) * Math.max(this.tIn0, 0);
          const ramp = this.timer / t.torqueS;
          this.cOn = Math.max(this.cOn, goal * Math.min(ramp, 1 + 0.5 * Math.max(0, ramp - 1)));
          s.command[on] = clamp(this.cOn / mu(on), s.command[on]!, 1);
          if (!this.released) {
            const crossed = s.torque[off]! * this.sign0 <= 0 || s.state[off] !== LOCKED;
            if (crossed && t.release === 'late' && this.late === 0) this.late = t.lateS;
            else if (crossed && t.release !== 'late') this.letGo(s);
            if (this.late > 0 && (this.late -= dt) <= 0) this.letGo(s);
          }
          if (this.released && (t.release !== 'early' || this.timer >= t.torqueS)) {
            this.timer = 0;
            this.te0 = input.engineNm;
            this.gap0 = this.gap(s, this.target);
            this.cOn = Math.max(this.cOn, this.inertiaCapacity(s, this.target, on, this.gap0, t.inertiaS));
            s.command[on] = clamp(this.cOn / mu(on), s.command[on]!, 1);
            this.phase = 'inertia';
          }
          return 0;
        }
        // Downshift: the input has reached the new speed; the oncoming element closes, the offgoing one lets go.
        const share = Math.min(1, this.timer / DOWN_TORQUE_S);
        s.command[on] = Math.max(s.command[on]!, share);
        s.command[off] = Math.min(s.command[off]!, 1 - share);
        if (s.state[on] === LOCKED || share >= 1) {
          s.command[off] = 0;
          this.enterFinish();
        }
        return 0;
      }
      case INERTIA: {
        const gap = this.gap(s, this.target);
        const j = this.swingInertia(s);
        if (up) {
          // Behind the schedule (the gap closing slower than gap0·(1 − t/T)), the oncoming clamp rises.
          const want = this.gap0 * Math.max(0, 1 - this.timer / t.inertiaS);
          if (gap > want) this.cOn += dt * SCHEDULE_GAIN * this.holdOf(this.target, on) * ((j * (gap - want)) / (t.inertiaS * t.inertiaS));
          s.command[on] = clamp(this.cOn / mu(on), s.command[on]!, 1);
          if (s.state[on] === LOCKED || gap <= 0) {
            this.enterFinish();
            return this.cut;
          }
          this.cut = this.reducing(s) ? (this.outputInertia(s) * this.gap0) / t.inertiaS : 0;
          return this.cut;
        }
        // Power-on downshift: the offgoing element slips so the input rises to the new speed in downInertiaS.
        const rise = -this.gap0;
        if (this.cOff < 0) {
          this.cOff = Math.max(0, this.holdOf(this.from, off) * (Math.max(this.tIn0, 0) - (j * rise) / t.downInertiaS));
        }
        const want = -rise * Math.max(0, 1 - this.timer / t.downInertiaS);
        if (gap < want) this.cOff = Math.max(0, this.cOff - dt * SCHEDULE_GAIN * this.holdOf(this.from, off) * ((j * (want - gap)) / (t.downInertiaS * t.downInertiaS)));
        s.command[off] = Math.min(s.command[off]!, this.cOff / mu(off));
        if (gap >= -0.01 * Math.abs(rise) - 1) {
          this.timer = 0;
          this.phase = 'torque';
        }
        return 0;
      }
      case SWAP: {
        // Power off: the offgoing lets go while the oncoming takes hold, then slips the input to its speed.
        const share = Math.min(1, this.timer / SWAP_S);
        s.command[off] = Math.min(s.command[off]!, 1 - share);
        if (share >= 1) {
          s.command[off] = 0;
          if (this.cOn === 0) this.cOn = this.inertiaCapacity(s, this.target, on, this.gap(s, this.target), t.inertiaS);
          const gap = Math.abs(this.gap(s, this.target));
          const want = Math.abs(this.gap0) * Math.max(0, 1 - (this.timer - SWAP_S) / t.inertiaS);
          if (gap > want) this.cOn += dt * SCHEDULE_GAIN * this.holdOf(this.target, on) * ((this.swingInertia(s) * (gap - want)) / (t.inertiaS * t.inertiaS));
        }
        s.command[on] = clamp((share * this.cOn) / mu(on), s.command[on]!, 1);
        if (share >= 1 && s.state[on] === LOCKED) this.enterFinish();
        return 0;
      }
      case FINISH: {
        // The cut ends at the lock: the input's slowing, which it stood in for, ends there too, so the output keeps
        // the new gear's torque.
        s.command[on] = Math.min(1, s.command[on]! + dt / FINISH_S);
        s.command[off] = 0;
        if (s.command[on]! >= 1 && this.timer >= FINISH_S) {
          this.gear = this.target;
          this.phase = 'engaged';
          this.off = -1;
          this.on = -1;
          this.kickdown = false;
          this.dwell = DWELL_S;
        }
        return 0;
      }
    }
    return 0;
  }

  /** The oncoming element's capacity for the inertia phase: what it holds at the input torque, plus the input's slowing. */
  private inertiaCapacity(s: DrivetrainSolver, to: number, on: number, gap: number, seconds: number): number {
    const j = this.swingInertia(s);
    const drive = Math.max(this.tIn0, 0);
    // With the cut, the engine gives back the part of the input's slowing that would reach the output; the element
    // holds what it held, plus the part the box's own members take on their way (outputInertia).
    const cut = this.phase === 'torque' && this.reducing(s) ? this.outputInertia(s) : 0;
    return this.holdOf(to, on) * (drive + (Math.max(0, j - cut) * Math.abs(gap)) / seconds);
  }

  /** The cut works only with the engine on the input: the lock-up shut. Through the open converter it would only slow the pump. */
  private reducing(s: DrivetrainSolver): boolean {
    return this.tuning.reduce && s.state[this.spec.lockup] === LOCKED;
  }

  private letGo(s: DrivetrainSolver): void {
    s.command[this.off] = 0;
    this.released = true;
  }

  private enterFinish(): void {
    this.timer = 0;
    this.phase = 'finish';
  }

  snapshotSize(): number {
    return SNAPSHOT + this.lockupControl.snapshotSize() + this.gradeHold.snapshotSize();
  }

  snapshot(out: Float64Array, o: number): void {
    const v = [
      SELECTOR.indexOf(this.selector), this.gear, this.target, SHIFT_PHASES.indexOf(this.phase), this.brake, this.pedal,
      this.traction ? 1 : 0, this.capOn ? 1 : 0, this.lockupHold ? 1 : 0, this.lockupOn ? 1 : 0, this.kickdown ? 1 : 0,
      this.off, this.on, this.from, this.timer, this.dwell, this.sign0, this.released ? 1 : 0, this.late, this.tIn0,
      this.gap0, this.cOn, this.cOff, this.cut, this.te0, this.tcs, this.maxNm === Number.POSITIVE_INFINITY ? -1 : this.maxNm,
      this.heldLockup ? 1 : 0, this.throttle ?? -1,
    ];
    for (let i = 0; i < SNAPSHOT; i++) out[o + i] = v[i]!;
    this.lockupControl.snapshot(out, o + SNAPSHOT);
    this.gradeHold.snapshot(out, o + SNAPSHOT + this.lockupControl.snapshotSize());
  }

  restore(from: Float64Array, o: number): void {
    const v = (i: number) => from[o + i]!;
    this.selector = SELECTOR[v(0)] ?? 'N';
    this.gear = v(1);
    this.target = v(2);
    this.phase = SHIFT_PHASES[v(3)] ?? 'engaged';
    this.brake = v(4);
    this.pedal = v(5);
    this.traction = v(6) === 1;
    this.capOn = v(7) === 1;
    this.lockupHold = v(8) === 1;
    this.lockupOn = v(9) === 1;
    this.kickdown = v(10) === 1;
    this.off = v(11);
    this.on = v(12);
    this.from = v(13);
    this.timer = v(14);
    this.dwell = v(15);
    this.sign0 = v(16);
    this.released = v(17) === 1;
    this.late = v(18);
    this.tIn0 = v(19);
    this.gap0 = v(20);
    this.cOn = v(21);
    this.cOff = v(22);
    this.cut = v(23);
    this.te0 = v(24);
    this.tcs = v(25);
    this.maxNm = v(26) < 0 ? Number.POSITIVE_INFINITY : v(26);
    this.heldLockup = v(27) === 1;
    this.throttle = v(28) < 0 ? null : v(28);
    this.lockupControl.restore(from, o + SNAPSHOT);
    this.gradeHold.restore(from, o + SNAPSHOT + this.lockupControl.snapshotSize());
  }
}
