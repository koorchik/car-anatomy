// What the first six steps of «How a car works» let the visitor do (stage H3), as state without the page: how much fuel
// a drop has, the crank turned by hand, and the driver of the car on the lift, who works the engine, the clutch and the
// lever between the steps so that the drivetrain never has to be put together again. The page (controls.ts) gives it
// the visitor's hands and passes its orders to the Drive through LivePort; tests/how-live.test.ts runs the same orders on
// the real core in Node. No DOM, no Three.js, no t().

import { clampPedal } from '../../drivetrain/elements.ts';
import type { EngineState } from '../../engine/sim.ts';
import { RAD_PER_DEG, RPM_PER_RAD_S, type CrankDegrees, type Degrees, type NewtonMetres, type Rpm, type Seconds } from '../../shared/units.ts';
import type { VehicleCommand } from '../../vehicle/vehicle-load.ts';
import type { SoundLevel } from '../../shell/sound-level.ts';
import type { HowStepId } from './steps.ts';
import { oneOf } from '../../shared/parse.ts';

/** The steps with a control of this stage, in the order of the route. */
export const LIVE_STEPS = ['fuel', 'piston', 'crank', 'clutch', 'gears', 'differential'] as const;
export type LiveStep = (typeof LIVE_STEPS)[number];

export const isLive = (id: HowStepId): id is LiveStep => oneOf(LIVE_STEPS, id) !== null;
/** The steps the car drives itself on, in real time; on the two before them the crank turns slowly. */
export const drives = (id: HowStepId): boolean => isLive(id) && id !== 'fuel' && id !== 'piston';

// ---------------------------------------------------------------------------------------------------------------
// The drop and the push of its gas

/** The slider of the drop: half of it to all of it, as a share of the charge at full throttle. */
export const DROP = { least: 0.5, most: 1 } as const;
export const dropShare = (value: number): number => Math.min(DROP.most, Math.max(DROP.least, Number.isFinite(value) ? value : DROP.most));

/** The gas pushes hardest this far after the top [estimate: 12 to 18° in a petrol engine at its best spark]. */
const PEAK_AT = 15 as CrankDegrees;
/** What the compression alone has reached at the top, of the peak at full throttle [estimate]. */
const AT_TOP = 0.35;
/** Exponent of the burnt gas's expansion [estimate: 1.25 to 1.35]. */
const EXPANSION = 1.3;
/** The exhaust valve opens about here and lets the rest of the pressure out [estimate]. */
const LET_OUT = { from: 130 as CrankDegrees, to: 180 as CrankDegrees };

/** The crank mechanism's shape and squeeze: what the push needs of an engine. */
export interface PushShape {
  /** Crank radius over rod length. */
  readonly lambda: number;
  readonly compression: number;
}

/** The cylinder's volume over the swept one at an angle from the top. */
function volume({ lambda, compression }: PushShape, angle: number): number {
  const a = angle * RAD_PER_DEG;
  const down = (1 - Math.cos(a) + (1 - Math.sqrt(1 - (lambda * Math.sin(a)) ** 2)) / lambda) / 2;
  return 1 / (compression - 1) + down;
}

/**
 * The gas's push on the piston in its working stroke, as a share of the peak at full throttle; 0 in the other strokes,
 * where the piston works on the gas. `phase` is the cycle's, 0 at the spark's top (cyclePhase), `charge` the drop's.
 * A picture's shape, not the cycle: the pressure rises to its peak and falls as the gas grows, in proportion to the
 * charge. It stands in until the computed cycles are here (fire.ts), whose own pressure the arrow then takes.
 */
export function gasPush(shape: PushShape, phase: number, charge: number): number {
  const angle = phase * 720;
  if (angle < 0 || angle >= 180) return 0;
  if (angle < PEAK_AT) return charge * (AT_TOP + (1 - AT_TOP) * Math.sin((angle / PEAK_AT) * (Math.PI / 2)) ** 2);
  const grown = (volume(shape, PEAK_AT) / volume(shape, angle)) ** EXPANSION;
  const shut = 1 - Math.min(1, Math.max(0, (angle - LET_OUT.from) / (LET_OUT.to - LET_OUT.from)));
  return charge * grown * shut;
}

// ---------------------------------------------------------------------------------------------------------------
// The crank turned by hand

/** Strokes in the order of the hand's scale, which starts where the cylinder begins to fill. */
export const HAND_STROKES = ['intake', 'compression', 'power', 'exhaust'] as const;
export type HandStroke = (typeof HAND_STROKES)[number];

/** The scale of the crank's handle, 0 to 720°, from the cycle's phase. */
export const handAngle = (phase: number): CrankDegrees => ((((phase + 0.5) % 1) + 1) % 1 * 720) as CrankDegrees;
export const strokeAtHand = (angle: CrankDegrees): HandStroke => HAND_STROKES[Math.min(3, Math.floor((((angle % 720) + 720) % 720) / 180))]!;

/** How fast the crank follows the hand, of the way left a second. */
const HAND_RATE = 14;
/** The crank turns by itself this fast until the visitor takes it, degrees a second. */
const SELF_TURN = 80;
/** On the drop's step: slowly while it burns, quickly between two sparks, and at once to the next one after a change. */
const BURN_TURN = { burning: 42, between: 210, hurry: 620 } as const;
/** Where it burns, in phases of the cycle: from a little before the spark to the end of the push. */
const BURNING = { from: 0.945, to: 0.13 } as const;

export class HandCrank {
  /** The visitor has taken it: it no longer turns by itself. */
  touched = false;
  private pending = 0;
  private hurrying = false;

  /** The step has come: the crank turns by itself again until it is touched. */
  start(): void {
    this.touched = false;
    this.pending = 0;
    this.hurrying = false;
  }

  /** The hand moves the crank by this much, on or back. */
  turn(by: CrankDegrees): void {
    this.touched = true;
    this.pending += by;
  }

  /** The drop has another size: on to the next spark, to see it. */
  hurry(): void {
    this.hurrying = true;
  }

  /** How far the crank turns in this frame, at the front cylinder's phase. */
  advance(step: 'fuel' | 'piston', phase: number, dt: number): CrankDegrees {
    if (step === 'piston') {
      if (!this.touched) return (SELF_TURN * dt) as CrankDegrees;
      const by = this.pending * Math.min(1, HAND_RATE * dt);
      this.pending -= by;
      return by as CrankDegrees;
    }
    const burning = phase >= BURNING.from || phase < BURNING.to;
    if (burning) this.hurrying = false;
    const speed = this.hurrying ? BURN_TURN.hurry : burning ? BURN_TURN.burning : BURN_TURN.between;
    // Not past the start of the burning in one step, whatever the frame.
    const left = burning ? Infinity : (BURNING.from - phase) * 720 + 1;
    return Math.min(left, speed * dt) as CrankDegrees;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The driver of the car on the lift

/** Where the driver's orders go: the Drive on the page, the simulation itself in the test. */
export interface LivePort {
  start(): void;
  stop(): void;
  pedal(value: number): void;
  command(command: VehicleCommand): void;
}

/** What the driver sees of the car in a frame. */
export interface LiveReading {
  state: EngineState;
  /** The gear that holds, 'N' while none does. */
  gear: string;
  /** Speeds of the four wheels, rad/s. */
  wheels: ArrayLike<number>;
}

/**
 * The step of the clutch shows the disc slip and an engine stall, so the wheels need something to resist with: on the
 * lift they hang and weigh the engine down with next to nothing. A light brake stands in for the car's weight, and the
 * high gear passes more of it on. Together a pedal let up within a second stalls the engine, and one let up over two
 * seconds does not [measured on the core, tests/how-live.test.ts].
 */
export const CLUTCH_GEAR = '4';
export const CLUTCH_BRAKE = 80 as NewtonMetres;
/** The gear the lever stands in until the visitor moves it. */
export const FIRST_GEAR = '1';
export const LEVER = ['1', '2', '3', '4', '5'] as const;
/** The held wheel's brake, of its floored torque: as on the overview's lift. */
const HOLD = 0.3;
/**
 * Once let go, the wheels would turn unequally for minutes: a hanging wheel has nothing to speed it up. The driver
 * brakes the faster one a little until they turn alike, by this share of the floored torque and to this difference, rad/s.
 */
const EVEN = { brake: 0.03, from: 1.2, to: 0.3 } as const;

/** The foot on the clutch, shares of its travel a second: down, up behind the visitor's hand, and up by itself after a shift. */
const FOOT = { down: 7, hand: 4, up: 0.9 } as const;
/** Floored enough for the lever and the starter. */
const FLOORED = 0.95;
/** How the disc is pressed as the pedal comes up: gently over the first part of the way, then the rest [estimate]. */
const BITE = { travel: 0.75, clamp: 0.2, ease: 1.5 } as const;
/** The words about a stall stay this long before the engine starts again. */
export const STALL_FOR = 4 as Seconds;
/** For this long after an order to start the state reported may still be the one before it: the audio thread answers late. */
const ANSWERS_IN = 1 as Seconds;

/** The share of the clutch's clamp with the pedal this far down, 1 floored. */
export function biteAt(pedal: number): number {
  const up = Math.min(1, Math.max(0, 1 - pedal));
  if (up < BITE.travel) return BITE.clamp * (up / BITE.travel) ** BITE.ease;
  return BITE.clamp + (1 - BITE.clamp) * ((up - BITE.travel) / (1 - BITE.travel)) ** 2;
}

const NOTHING_SENT = { clutch: -1, brake: 0, wheel: 0, other: 0, gas: 0 };

export class LiveDriver {
  /** The clutch pedal, 1 floored, where the foot has it now. */
  clutch = 0;
  /** The visitor's own pedal on the clutch's step. */
  clutchHand = 1;
  /** The gear the visitor's lever asks for on the steps of the gearbox and the differential. */
  lever: string = FIRST_GEAR;
  /** One rear wheel held by hand. */
  held = false;
  /** Seconds the words about the last stall have left; 0 when there is nothing to say. */
  stalled = 0;
  /** The visitor has the engine on: the third step's button. The steps after it run it in any case. */
  engineOn = false;
  private step: LiveStep = 'fuel';
  private port: LivePort | null = null;
  /** The clutch step's brake as a share of the rear wheels' floored torque. */
  private brake = 0;
  /** The wheel the hand holds and the one across from it. */
  private wheel = 0;
  private other = 0;
  private evening = false;
  private asked = 'N';
  private sent = { ...NOTHING_SENT };
  private gas = 0;
  /** Seconds since the last order to start; null after a stop or a stall. */
  private started: number | null = null;

  /**
   * The car is on the crank, new: in neutral, at rest, the engine off. `brakeNm`: the floored brake's torque at a rear
   * wheel; `wheel`: the one held by hand, `other`: across from it. What the visitor chose before counts from now.
   */
  attach(port: LivePort, brakeNm: number, wheel: number, other: number): void {
    this.port = port;
    this.asked = 'N';
    this.sent = { ...NOTHING_SENT };
    this.started = null;
    this.stalled = 0;
    this.clutch = 0;
    this.brake = CLUTCH_BRAKE / brakeNm;
    this.wheel = wheel;
    this.other = other;
    // The route works the clutch itself: the auto clutch would hold it open at idle for want of gas.
    port.command({ kind: 'vehicle', action: 'autoClutch', on: false });
  }

  /** The car is off the crank: orders wait for the next one, which starts with the pedal down and both wheels free. */
  detach(): void {
    this.port = null;
    this.stalled = 0;
    this.clutchHand = 1;
    this.held = false;
  }

  get at(): LiveStep {
    return this.step;
  }

  /** The step shown. Its own control starts afresh; the lever, the engine and the gas are the visitor's and stay. */
  enter(step: LiveStep): void {
    // Going on past the third step is as good as its button.
    if (drives(step) && step !== 'crank') this.engineOn = true;
    if (step === this.step) return;
    this.step = step;
    this.stalled = 0;
    this.held = false;
    if (step === 'clutch') this.clutchHand = 1;
  }

  /** The third step's button. */
  ignition(on: boolean): void {
    this.engineOn = on;
  }

  throttle(value: number): void {
    this.gas = value;
  }

  /** The gear this step wants. */
  get wanted(): string {
    return this.step === 'clutch' ? CLUTCH_GEAR : this.step === 'gears' || this.step === 'differential' ? this.lever : 'N';
  }

  frame(dt: number, r: LiveReading): void {
    if (!this.port) return;
    this.shift(dt, r);
    this.brakes(r);
    this.engine(dt, r);
    const gas = drives(this.step) && this.engineOn ? this.gas : 0;
    if (gas !== this.sent.gas) this.port.pedal((this.sent.gas = gas));
  }

  /** The lever and the foot on the clutch: down, the gear, up again, at the visitor's pace on the clutch's own step. */
  private shift(dt: number, r: LiveReading): void {
    const { wanted } = this;
    if (this.asked !== wanted && this.clutch >= FLOORED) {
      this.asked = wanted;
      this.port!.command({ kind: 'vehicle', action: 'gear', gear: wanted });
    }
    const shifting = this.asked !== wanted || r.gear !== wanted;
    // In gear the foot keeps the clutch down until the engine runs: let up on the starter, it would never catch.
    const down = shifting || this.stalled > 0 || (wanted !== 'N' && r.state !== 'running');
    const own = this.step === 'clutch' && !down;
    const to = down ? 1 : own ? this.clutchHand : 0;
    const rate = to > this.clutch ? FOOT.down : own ? FOOT.hand : FOOT.up;
    this.clutch += Math.max(-rate * dt, Math.min(rate * dt, to - this.clutch));
    const pedal = Math.round(clampPedal(biteAt(this.clutch)) * 1000) / 1000;
    if (pedal !== this.sent.clutch) this.port!.command({ kind: 'vehicle', action: 'clutch', pedal: (this.sent.clutch = pedal) });
  }

  private brakes(r: LiveReading): void {
    const brake = this.step === 'clutch' ? this.brake : 0;
    if (brake !== this.sent.brake) this.port!.command({ kind: 'vehicle', action: 'brake', value: (this.sent.brake = brake) });
    const hold = this.step === 'differential' && this.held ? HOLD : 0;
    if (hold !== this.sent.wheel) this.port!.command({ kind: 'vehicle', action: 'wheelBrake', wheel: this.wheel, value: (this.sent.wheel = hold) });
    const ahead = r.wheels[this.other]! - r.wheels[this.wheel]!;
    this.evening = !hold && !brake && ahead > (this.evening ? EVEN.to : EVEN.from);
    const even = this.evening ? EVEN.brake : 0;
    if (even !== this.sent.other) this.port!.command({ kind: 'vehicle', action: 'wheelBrake', wheel: this.other, value: (this.sent.other = even) });
  }

  /** Starts and stops the engine for the step, and starts it again after a stall once the page has said why. */
  private engine(dt: number, r: LiveReading): void {
    const wantsOn = drives(this.step) && this.engineOn;
    if (!wantsOn) {
      if (this.started !== null) this.port!.stop();
      this.started = null;
      this.stalled = 0;
      return;
    }
    if (this.started !== null) this.started += dt;
    if (this.started !== null && this.started > ANSWERS_IN && r.state !== 'running' && r.state !== 'cranking') {
      this.started = null;
      this.port!.stop();
      this.stalled = STALL_FOR;
      if (this.step === 'clutch') this.clutchHand = 1;
    }
    if (this.stalled > 0) {
      this.stalled = Math.max(0, this.stalled - dt);
      return;
    }
    const free = r.gear === 'N' || this.clutch >= FLOORED;
    if (free && this.started === null) {
      this.started = 0;
      this.port!.start();
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// All of it together: what the card and the picture share

/** What the picture shows now, for the card's words and figures. Speeds in rpm. */
export interface LiveShown {
  /** The front cylinder's place in its cycle. */
  phase: number;
  /** The engine turns by itself now, or its starter turns it. */
  running: boolean;
  engine: Rpm;
  /** The clutch disc, on the gearbox's shaft. */
  disc: Rpm;
  /** The rear wheels: the one the hand holds and the other. */
  held: Rpm;
  other: Rpm;
  /** The angles the picture has the crank and a rear wheel at, growing as they turn on. */
  crank: Degrees;
  wheel: Degrees;
}

/** The state of the route's controls: the card's hands write it, the picture reads it, and it outlives both. */
export class HowLive {
  /** The drop's size, a share of the charge at full throttle. */
  drop: number = DROP.most;
  readonly crank = new HandCrank();
  readonly driver = new LiveDriver();
  /** Nothing is heard until the visitor asks for it here: the engine's button of the third step, or the sound's own. */
  private asked = false;
  /** The site's one volume and mute, which the route's own controls work too. */
  private readonly level: SoundLevel;
  /** The car is on the crank: the controls of its steps work. */
  ready = false;
  readonly shown: LiveShown = { phase: 0, running: false, engine: 0 as Rpm, disc: 0 as Rpm, held: 0 as Rpm, other: 0 as Rpm, crank: 0 as Degrees, wheel: 0 as Degrees };

  constructor(level: SoundLevel) {
    this.level = level;
  }

  /** The route is not heard: nobody has asked for it yet, or the site's sound is off. */
  get muted(): boolean {
    return !this.asked || this.level.muted;
  }

  /** The visitor silenced the site, here or on another page: starting the engine then leaves it silent. */
  get silenced(): boolean {
    return this.level.muted;
  }

  get volume(): number {
    return this.level.volume;
  }

  /** The slider: moving it asks for the sound, moving it to nothing silences it. */
  setVolume(volume: number): void {
    this.level.setVolume(volume);
    if (volume > 0) this.asked = true;
  }

  enter(step: LiveStep): void {
    if (step === 'fuel' || step === 'piston') this.crank.start();
    this.driver.enter(step);
  }

  /** The visitor's own switch of the sound, on whichever step. */
  mute(muted: boolean): void {
    if (!muted) this.asked = true;
    this.level.setMuted(muted);
  }

  /** The page is left: on coming back the route is silent and the engine off until the visitor asks again, as at first. */
  leave(): void {
    this.asked = false;
    this.driver.ignition(false);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Time and figures

/** How quickly the shown speed goes from one pace to another, 1/s: nearly there in the camera's flight. */
const PACE_RATE = 4.5;

/**
 * The share of its real speed the picture turns at. It changes evenly in proportions: from real time to a hundredth of
 * it, a straight line would stay fast almost to the end and then stop.
 */
export class Pace {
  value: number;

  constructor(value = 1) {
    this.value = value;
  }

  toward(share: number, dt: number): number {
    const at = Math.log(this.value);
    this.value = Math.exp(at + (Math.log(share) - at) * Math.min(1, PACE_RATE * dt));
    if (Math.abs(this.value / share - 1) < 0.005) this.value = share;
    return this.value;
  }
}

/** The disc's own speed behind a slipping clutch. */
export const discRpm = (rpm: number, slipRadS: number): Rpm => (rpm - slipRadS * RPM_PER_RAD_S) as Rpm;
