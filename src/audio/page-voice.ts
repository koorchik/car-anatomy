// The voice of a page whose car steps on the main thread (drivetrains plan, decision 16; stage V10b): the sliding tyres,
// the motors with their reductions and the knock of the driveline's backlash. It has nothing to do with the engine: no
// Drive, no EngineSim, no snapshots. The page sends a PageSoundFrame every animation frame, page-worklet.ts plays it.
// No DOM and no Web Audio here, so the tests and scripts/page-voice.ts hear the same samples.
//
// - Tyres: TyreVoice, as in the car's drive, from each wheel's slip power and slip speed (tyreSlip).
// - Motors: motor-sound.ts gives the frequencies and levels. The electrical tones are three sines here; the meshes of
//   the reductions go through the whine of GearVoice.
// - Backlash: GearVoice's knock, its amplitude ∝ √E of the impact. One frame, one knock.
//
// The frames come some 60 times a second, so every value runs in a straight line to the frame's own over the time the
// frame stands for: a tone that climbs glides instead of climbing stairs. If the frames stop (the page hangs), the
// voice fades away instead of holding its last note.
//
// Slowed down, a tone would have to sound at a pitch the car does not have, or at the true one while the picture turns
// slowly; so the motors are silent whenever the page's pace is not the real one. The tyres are noise and the knock is a
// single blow: neither tells a wrong speed, and both go on.

import { softClip } from './dsp.ts';
import { GearVoice } from './gear-voice.ts';
import type { ListenPosition } from './synth.ts';
import { TyreVoice, TYRES_AT } from './tyre-voice.ts';
import type { MeshWhine } from '../drivetrain/gear-whine.ts';
import type { MotorTones } from '../drivetrain/motor-sound.ts';
import type { GearSound } from '../drivetrain/synchro.ts';
import type { Hertz, Joules, Seconds } from '../shared/units.ts';
import { newTyreSlip, type TyreSlip } from '../vehicle/tyre-slip.ts';

/** What the page's car sounds like on a frame. Plain data. */
export interface PageSoundFrame {
  /** The sliding of each wheel; null: a car without a road. */
  tyres: TyreSlip | null;
  /** At most MOTORS of them. */
  motors: readonly MotorTones[];
  /** Energy of the backlash's impacts since the last frame, J. */
  lashJ: Joules;
  /** Car's seconds per second on the page: 1 is real time. */
  pace: number;
  /** Time on the page since the last frame, s. */
  dt: Seconds;
}

/** @source sound/numerics */
export const MOTORS = 2;
/** The meshes of MotorTones; the constant of motor-sound.ts would bring the gears' geometry into the worklet. @source sound/numerics */
const MOTOR_MESHES = 2;

/** Multiples of the electrical frequency and their amplitudes, scaled to unit RMS below (motor-sound.ts) [estimates]. @source sound/motor-orders */
export const ELECTRIC_TONES: ReadonlyArray<readonly [number, number]> = [
  [1, 0.6],
  [2, 1],
  [6, 0.45],
];
const TONES_RMS = Math.sqrt(ELECTRIC_TONES.reduce((sum, [, a]) => sum + (a * a) / 2, 0));

/** The motors and the knock at each listening position: both come through the car's own metal [estimates]. @source sound/page-mix */
const MOTORS_AT: Record<ListenPosition, number> = { exhaust: 1, bay: 0.8, cabin: 0.6 };
/** @source sound/page-mix */
const LASH_AT: Record<ListenPosition, number> = { exhaust: 1, bay: 0.7, cabin: 0.9 };
/** The knock over its level in the car's drive: here no engine stands beside it [estimate]. @source sound/page-mix */
const LASH_GAIN = 3;
/** The page's whole level: a burnout of two wheels about as loud here as with the engine in the car's drive [estimate]. @source sound/page-mix */
const PAGE_GAIN = 1.6;

/** Samples between two moves of the voices' controls. @source sound/numerics */
const CONTROL = 16;
/** A frame stands for its own time within these, s. @source sound/numerics */
const FRAME_S: readonly [number, number] = [1 / 240, 1 / 10];
/** Without a frame for this long the voice fades, over the second time, s. @source sound/numerics */
const STALE_S = 0.25;
/** @source sound/numerics */
const FADE_S = 0.1;
/** The levels follow their controls, and the listener walks, within these, s. @source sound/numerics */
const LEVEL_S = 0.003;
/** @source sound/numerics */
const LISTEN_S = 0.05;
const TAU = 2 * Math.PI;

// The controls, one after another in one array: four slip powers and four slip speeds, then for each motor the
// electrical frequency and its level and for each mesh the tooth frequency, the shaft's and the level.
/** @source sound/numerics */
const WHEELS = 4;
const MOTOR_AT0 = 2 * WHEELS;
const PER_MOTOR = 2 + 3 * MOTOR_MESHES;
const CONTROLS = MOTOR_AT0 + MOTORS * PER_MOTOR;

/** @source sound/page-mix */
export class PageVoice {
  private readonly fs: number;
  private readonly tyres: TyreVoice;
  private readonly gears: GearVoice;
  private readonly slip: TyreSlip = newTyreSlip();
  private readonly whine: MeshWhine;
  private readonly now = new Float64Array(CONTROLS);
  private readonly goal = new Float64Array(CONTROLS);
  private readonly step = new Float64Array(CONTROLS);
  /** Control steps left to the goal, and samples since the last frame. */
  private left = 0;
  private waited = 0;
  private faded = true;
  /** Samples to the next move of the controls. */
  private wait = 0;
  private readonly phase = new Float64Array(MOTORS);
  private readonly level = new Float64Array(MOTORS);
  private readonly levelGlide: number;
  private readonly listenGlide: number;
  private at: ListenPosition = 'exhaust';
  private mixTyres = 1;
  private mixMotors = 1;
  private mixLash = 1;

  constructor(fs: Hertz) {
    this.fs = fs;
    this.tyres = new TyreVoice(fs);
    this.gears = new GearVoice(fs);
    const n = MOTORS * MOTOR_MESHES;
    this.whine = { count: n, hz: new Float64Array(n), shaftHz: new Float64Array(n), level: new Float64Array(n), coast: 0 };
    this.levelGlide = 1 - Math.exp(-1 / (LEVEL_S * fs));
    this.listenGlide = 1 - Math.exp(-1 / (LISTEN_S * fs));
  }

  setListen(position: ListenPosition): void {
    this.at = position;
  }

  /** The page's next frame. */
  set(frame: PageSoundFrame): void {
    const { goal, now } = this;
    goal.fill(0);
    if (frame.tyres) {
      for (let i = 0; i < WHEELS; i++) {
        goal[i] = frame.tyres.powerW[i]!;
        goal[WHEELS + i] = frame.tyres.speed[i]!;
      }
    }
    if (frame.pace === 1) {
      let coast = 0;
      frame.motors.slice(0, MOTORS).forEach((m, k) => {
        const at = MOTOR_AT0 + k * PER_MOTOR;
        this.tone([at], [m.electricHz], at + 1, m.electricLevel);
        for (let j = 0; j < MOTOR_MESHES; j++) {
          const mesh = at + 2 + 3 * j;
          this.tone([mesh, mesh + 1], [m.meshHz[j]!, m.meshShaftHz[j]!], mesh + 2, m.meshLevel[j]!);
        }
        coast = Math.max(coast, m.coast);
      });
      this.whine.coast = coast;
    }
    // A tone going out keeps its pitch to the end.
    for (let k = 0; k < MOTORS; k++) {
      const at = MOTOR_AT0 + k * PER_MOTOR;
      if (goal[at + 1] === 0) goal[at] = now[at]!;
      for (let j = 0; j < MOTOR_MESHES; j++) {
        const mesh = at + 2 + 3 * j;
        if (goal[mesh + 2] !== 0) continue;
        goal[mesh] = now[mesh]!;
        goal[mesh + 1] = now[mesh + 1]!;
      }
    }
    if (frame.lashJ > 0) this.knock(frame.lashJ);
    this.waited = 0;
    this.faded = false;
    this.run(Math.min(FRAME_S[1], Math.max(FRAME_S[0], frame.dt)));
  }

  /** A tone's frequencies and its level; one that was silent starts at its pitch instead of sweeping up to it. */
  private tone(at: readonly number[], hz: readonly number[], levelAt: number, level: number): void {
    at.forEach((i, n) => {
      this.goal[i] = hz[n]!;
      if (this.now[levelAt] === 0) this.now[i] = hz[n]!;
    });
    this.goal[levelAt] = level;
  }

  /** Starts every control towards its goal, `seconds` away. */
  private run(seconds: number): void {
    this.left = Math.max(1, Math.round((seconds * this.fs) / CONTROL));
    for (let i = 0; i < CONTROLS; i++) this.step[i] = (this.goal[i]! - this.now[i]!) / this.left;
  }

  private knock(joules: number): void {
    const sound: GearSound = { crunchHz: 0 as Hertz, clunkJ: 0 as Joules, lashJ: joules as Joules, whine: this.whine };
    this.gears.set(sound);
  }

  /** One move of the controls into the voices. */
  private move(): void {
    const { now, goal, step, slip, whine } = this;
    this.waited += CONTROL;
    if (!this.faded && this.waited > STALE_S * this.fs) {
      // Only the levels go: the tones and the tyres' colour stay while they die away.
      goal.set(now);
      goal.fill(0, 0, WHEELS);
      for (let k = 0; k < MOTORS; k++) {
        const at = MOTOR_AT0 + k * PER_MOTOR;
        goal[at + 1] = 0;
        for (let j = 0; j < MOTOR_MESHES; j++) goal[at + 4 + 3 * j] = 0;
      }
      this.faded = true;
      this.run(FADE_S);
    }
    if (this.left > 0) {
      this.left--;
      if (this.left === 0) now.set(goal);
      else for (let i = 0; i < CONTROLS; i++) now[i]! += step[i]!;
    }
    for (let i = 0; i < WHEELS; i++) {
      slip.powerW[i] = now[i]!;
      slip.speed[i] = now[WHEELS + i]!;
    }
    this.tyres.set(slip, CONTROL);
    for (let k = 0; k < MOTORS; k++) {
      for (let j = 0; j < MOTOR_MESHES; j++) {
        const mesh = MOTOR_AT0 + k * PER_MOTOR + 2 + 3 * j;
        const to = k * MOTOR_MESHES + j;
        whine.hz[to] = now[mesh]!;
        whine.shaftHz[to] = now[mesh + 1]!;
        whine.level[to] = now[mesh + 2]!;
      }
    }
    this.gears.setWhine(whine);
  }

  /** One sample of the motors' electrical tones. */
  private electric(): number {
    let sum = 0;
    for (let k = 0; k < MOTORS; k++) {
      const at = MOTOR_AT0 + k * PER_MOTOR;
      const target = this.now[at + 1]!;
      let level = this.level[k]!;
      if (level === 0 && target === 0) continue;
      level += (target - level) * this.levelGlide;
      if (target === 0 && level < 1e-7) level = 0;
      this.level[k] = level;
      const hz = this.now[at]!;
      let p = this.phase[k]! + hz / this.fs;
      p -= Math.floor(p);
      this.phase[k] = p;
      let tone = 0;
      for (let h = 0; h < ELECTRIC_TONES.length; h++) {
        const [order, a] = ELECTRIC_TONES[h]!;
        // A tone past the band the voice can make is left out rather than folded back.
        if (order * hz < 0.45 * this.fs) tone += a * Math.sin(TAU * order * p);
      }
      sum += (level * tone) / TONES_RMS;
    }
    return sum;
  }

  process(left: Float32Array, right: Float32Array): void {
    const { tyres, gears, at, listenGlide } = this;
    for (let i = 0; i < left.length; i++) {
      if (this.wait === 0) {
        this.move();
        this.wait = CONTROL;
      }
      this.wait--;
      this.mixTyres += (TYRES_AT[at] - this.mixTyres) * listenGlide;
      this.mixMotors += (MOTORS_AT[at] - this.mixMotors) * listenGlide;
      this.mixLash += (LASH_AT[at] - this.mixLash) * listenGlide;
      let mono = this.electric();
      if (!gears.whineIdle) mono += gears.whine();
      mono *= this.mixMotors;
      if (!gears.idle) mono += gears.next() * LASH_GAIN * this.mixLash;
      let l = mono;
      let r = mono;
      if (!tyres.idle) {
        tyres.next();
        l += tyres.left * this.mixTyres;
        r += tyres.right * this.mixTyres;
      }
      left[i] = softClip(l * PAGE_GAIN);
      right[i] = softClip(r * PAGE_GAIN);
    }
  }
}

/** A blow of the backlash in a run worked out ahead: when, in the run's own time, s, and its energy, J. */
export interface Knock {
  t: Seconds;
  joules: Joules;
}

/**
 * Energy of the knocks a replay passed between two frames, (from, to], J, for PageSoundFrame.lashJ. A replay that
 * jumped back or stood still passed none.
 */
export function knocksBetween(knocks: readonly Knock[], from: Seconds, to: Seconds): Joules {
  let sum = 0;
  for (const k of knocks) if (k.t > from && k.t <= to) sum += k.joules;
  return sum as Joules;
}
