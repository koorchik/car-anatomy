// A scripted drive of a catalogue car with the real engine on its drivetrain (stage K2c): start and idle, pull away in
// first, full throttle with an upshift near the power peak into every gear up to the top one, then lift, brake to a
// stop, neutral and idle again. scripts/render-audio.ts renders it (`--drive`), the tests drive it without sound.
//
// The driver is a quick, clean one [our protocol, estimates]: before each upshift the foot comes off in LIFT_S, then
// the lever moves and the auto clutch does the rest (control/manual.ts); the throttle comes back over the clutch's
// closing time. In the low gears the driver knows the car: the pedal gives no more engine torque than the driven tyres
// take at GRIP_SHARE of their peak (the map's torque inverted at the present speed), so the pull-away does not end in
// smoke. A driver who answered the wheels' slip instead would chase the first gear's shunt (3 Hz). The slip still
// counts, slowly, as the dynamic run's driver feels it (runs.ts), for a road the feed-forward does not know.
//
// Each shift is recorded with the engine speed the drop should reach: the speed at the lever times the ratio of the
// new gear to the old (the classic shift drop), and the same scaled by the road speed the car gained or lost while the
// clutch was open. Scripts and tests only: it reads the car records.

import type { EngineSim } from '../engine/sim.ts';
import { brakeTorque, mapValue } from '../engine/torque-map.ts';
import { CrankRpm, MetresPerS, Newtons, RadPerS, RPM_PER_RAD_S, Seconds } from '../shared/units.ts';
import { drivingMassKg } from '../vehicle/car.ts';
import { G } from '../vehicle/constants.ts';
import { longitudinalOf } from '../vehicle/tyre.ts';
import type { VehicleLoad } from '../vehicle/vehicle-load.ts';
import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import { overallRatio, type AwdDrive } from './awd.ts';
import type { CarDrive } from './car-model.ts';
import { CLOSE_S } from './control/manual.ts';
import { inputForForce, slipFor } from './runs.ts';
import { LOCKED } from './solver.ts';

export interface StoryOptions {
  /** Idle before the first gear, s. */
  idleS: Seconds;
  /** Upshift at this engine speed, rpm. */
  shiftRpm: CrankRpm;
  /** Full throttle in the top gear, s. */
  topS: Seconds;
  /** Brake pedal, 0…1, from TOP to the stop. */
  brake: number;
  /** Idle in neutral at the end, s. */
  endIdleS: Seconds;
  /**
   * Shift down a gear at a time while braking, each once the engine would turn no faster than DOWN_SHARE of shiftRpm
   * in the lower gear, down to second (the sound's test 7 hears shifts both ways). Off: the car brakes in top gear.
   */
  downshift?: boolean;
  /**
   * The foot stays on the gas through an upshift: an automated manual's actuator takes the engine's torque away and
   * gives it back itself (control/amt.ts, stage K17b), so the lever moves at once and the foot does not lift.
   */
  keepFoot?: boolean;
}

/**
 * A drive as the story's driver sees it (stage V3a1). One with both axles driven is one axle of four wheels to the
 * driver: their mean speed, the grip of all four, and the overall ratio and the axles' loss behind the gearbox.
 */
export function driverView(d: CarDrive | AwdDrive): CarDrive {
  if (!('awd' in d)) return d;
  const s = d.centre.device.kind === 'coupling' ? 0.5 : d.centre.frontShare;
  const first = d.gears[0]!;
  const axle = { ...d.rear, ratio: overallRatio(d, first.name) / first.ratio, efficiency: s * d.front.efficiency + (1 - s) * d.rear.efficiency };
  return { ...d, axle, driven: [RL, RR, FL, FR] } as unknown as CarDrive;
}

/** About the S14's power peak (6750 rpm) and 750 rpm under its limiter; a rule of thumb for any engine below. @source gearboxes/story-driver */
export const defaultStory = (cd: CarDrive): StoryOptions => ({
  idleS: Seconds(2.5),
  shiftRpm: CrankRpm(Math.round((cd.map.limitRpm * 0.9) / 100) * 100),
  topS: Seconds(3),
  brake: 0.55,
  endIdleS: Seconds(2),
});

/** A downshift while braking waits until the lower gear would turn the engine at this share of shiftRpm [estimate]. @source gearboxes/story-driver */
const DOWN_SHARE = 0.7;
/** The foot comes off before an upshift in this time, s [estimate]. @source gearboxes/story-driver */
export const LIFT_S = Seconds(0.1);
/** The lever waits this long in first before the pull-away, s [estimate]. @source gearboxes/story-driver */
const SETTLE_S = 0.4;
/** The driver's foot follows what they want with this time constant, s [estimate]. @source gearboxes/story-driver */
const FOOT_S = 0.08;
/** Below this road speed the driver allows the slip of this speed, m/s: the tyre's low-speed range (runs.ts). @source gearboxes/story-driver */
const SLIP_SPEED = 3;
/** Share of the driven tyres' peak force the driver's foot asks for [estimate]. @source gearboxes/story-driver */
const GRIP_SHARE = 0.95;
/** The driver feels the wheels' slip over this time, s [estimate]: slower than the shunt, so it does not chase it. @source gearboxes/story-driver */
const FEEL_S = 0.3;

export type StoryPhase = 'start' | 'idle' | 'select' | 'pull' | 'lift' | 'shift' | 'brake' | 'stopped' | 'done';

export interface ShiftRecord {
  from: string;
  to: string;
  /** When the lever moved, s, the engine speed then, rpm, and the road speed, m/s. */
  t: Seconds;
  rpmBefore: CrankRpm;
  speedBefore: MetresPerS;
  /** rpmBefore · i_new / i_old. */
  rpmDrop: CrankRpm;
  /** When the clutch locked in the new gear, s, the engine speed then, rpm, and the road speed, m/s; null until then. */
  tLocked: Seconds | null;
  rpmLocked: CrankRpm | null;
  speedLocked: MetresPerS | null;
  /** rpmDrop · speedLocked / speedBefore: the drop with the road speed the car gained or lost while the clutch was open. */
  rpmAtLock: CrankRpm | null;
  /** The driven wheels' speed through the final drive and the new gear at the lock, rpm: the tyres' slip included. */
  rpmWheels: CrankRpm | null;
}

/** @source gearboxes/story-driver */
export class DriveStory {
  readonly cd: CarDrive;
  readonly load: VehicleLoad;
  readonly sim: EngineSim;
  readonly o: StoryOptions;
  phase: StoryPhase = 'start';
  time = 0 as Seconds;
  readonly shifts: ShiftRecord[] = [];
  /** The downshifts while braking (StoryOptions.downshift), as 'from→to', with the time they were asked for, s. */
  readonly downshifts: Array<{ shift: string; t: Seconds }> = [];
  /** Highest road speed, m/s. */
  topSpeed = 0 as MetresPerS;
  private phaseTime = 0;
  private gear = 0;
  private want = 0;
  /** The wheels' slip as the driver feels it, over the allowed slip. */
  private felt = 0;
  private readonly peakSlip: number;
  private readonly tyre;

  constructor(cd: CarDrive, load: VehicleLoad, sim: EngineSim, o: StoryOptions = defaultStory(cd)) {
    this.cd = cd;
    this.load = load;
    this.sim = sim;
    // A dual-clutch box swaps its clutches under power (control/dct-car.ts): the foot stays down, and the script holds
    // the lever itself, as the paddles do (M), so the box's own map does not shift ahead of it.
    this.o = load.dct ? { ...o, keepFoot: true } : o;
    if (load.dct) load.command({ kind: 'vehicle', action: 'dctAuto', on: false });
    const share = cd.car.drive === 'fwd' ? cd.car.body.frontShare : 1 - cd.car.body.frontShare;
    this.peakSlip = slipFor(cd, Newtons(Number.POSITIVE_INFINITY), Newtons((drivingMassKg(cd.car) * G * share) / 2));
    this.tyre = longitudinalOf(cd.tyre);
  }

  get done(): boolean {
    return this.phase === 'done';
  }

  private to(phase: StoryPhase): void {
    this.phase = phase;
    this.phaseTime = 0;
  }

  private gearName(i: number): string {
    return this.cd.gears[i]!.name;
  }

  /**
   * The most pedal the driver gives: what makes the engine torque the driven tyres take at GRIP_SHARE of their peak
   * in this gear, eased while the felt slip is past the peak slip (runs.ts easing).
   */
  private grip(): number {
    const { load, cd, sim } = this;
    const bus = load.vehicle.bus;
    let force = 0;
    for (const i of cd.driven) force += GRIP_SHARE * this.tyre.peakMu(bus.fz[i]! as Newtons) * bus.fz[i]! * bus.surfaceMu[i]!;
    const gear = cd.gears[this.gear]!;
    const wheel = cd.driven.reduce((s, i) => s + bus.omega[i]!, 0) / cd.driven.length;
    const torque = inputForForce(cd, gear, Newtons(force), RadPerS(wheel * cd.axle.ratio * gear.ratio));
    // The pedal that gives that torque at the present speed (LoadedCrank: charge = pedal × the steady boost ratio);
    // brakeTorque rises with the charge, so bisect.
    const ratio = mapValue(cd.map, cd.map.pressureRatio, sim.rpm);
    const at = (pedal: number) => brakeTorque(cd.map, sim.rpm, pedal * ratio);
    let lo = 0;
    let hi = 1;
    if (at(1) <= torque) lo = 1;
    else {
      for (let k = 0; k < 20; k++) {
        const mid = (lo + hi) / 2;
        if (at(mid) < torque) lo = mid;
        else hi = mid;
      }
    }
    return lo * Math.max(0, Math.min(1, 2 - this.felt));
  }

  private feel(dt: number): void {
    const { load, cd } = this;
    const bus = load.vehicle.bus;
    const v = load.chassis.v;
    const slip = cd.driven.reduce((s, i) => s + bus.omega[i]! * cd.radius[i]!, 0) / cd.driven.length - v;
    this.felt += (slip / (this.peakSlip * Math.max(v, SLIP_SPEED)) - this.felt) * Math.min(1, dt / FEEL_S);
  }

  /** The lever into the next gear, and the shift recorded. */
  private upshift(): void {
    const { cd, sim, load } = this;
    const from = cd.gears[this.gear]!;
    const to = cd.gears[this.gear + 1]!;
    this.shifts.push({
      from: from.name, to: to.name, t: this.time, rpmBefore: sim.rpm, speedBefore: load.chassis.v, rpmDrop: CrankRpm((sim.rpm * to.ratio) / from.ratio),
      tLocked: null, rpmLocked: null, speedLocked: null, rpmAtLock: null, rpmWheels: null,
    });
    this.gear++;
    load.command({ kind: 'vehicle', action: 'gear', gear: to.name });
    this.to('shift');
  }

  /** Acts for the coming step of dt: the pedal, the lever and the brake. */
  drive(dt: Seconds): void {
    const { load, sim, o, cd } = this;
    const control = load.control;
    const solver = load.vehicle.solver;
    const v = load.chassis.v;
    this.topSpeed = MetresPerS(Math.max(this.topSpeed, v));
    const command = (gear: string) => load.command({ kind: 'vehicle', action: 'gear', gear });
    switch (this.phase) {
      case 'start':
        sim.start();
        this.to('idle');
        break;
      case 'idle':
        this.want = 0;
        if (this.phaseTime >= o.idleS) {
          command(this.gearName(0));
          this.gear = 0;
          this.to('select');
        }
        break;
      case 'select':
        if (control.gearIn(solver) === this.gearName(0) && this.phaseTime >= SETTLE_S) this.to('pull');
        break;
      case 'pull': {
        const top = this.gear === cd.gears.length - 1;
        this.want = Math.min(this.grip(), this.want + dt / CLOSE_S);
        if (!top && sim.rpm >= o.shiftRpm) {
          if (o.keepFoot) this.upshift();
          else this.to('lift');
        }
        else if (top && this.phaseTime >= o.topS) this.to('brake');
        break;
      }
      case 'lift':
        this.want = 0;
        if (this.phaseTime >= LIFT_S) this.upshift();
        break;
      case 'shift': {
        // The foot comes back as the clutch comes up, over its closing time.
        if (control.phase === 'closing' || control.phase === 'engaged') this.want = Math.min(this.grip(), this.want + dt / CLOSE_S);
        const rec = this.shifts.at(-1)!;
        const done = !load.dct || (!load.dct.active && control.sleeve === control.target);
        if (done && solver.state[control.activeClutch] === LOCKED && control.phase !== 'shifting' && control.phase !== 'opening' && !load.amt?.active) {
          rec.tLocked = this.time;
          rec.rpmLocked = sim.rpm;
          rec.speedLocked = v;
          rec.rpmAtLock = CrankRpm((rec.rpmDrop * v) / rec.speedBefore);
          const bus = load.vehicle.bus;
          const wheel = cd.driven.reduce((sum, i) => sum + bus.omega[i]!, 0) / cd.driven.length;
          rec.rpmWheels = CrankRpm(wheel * cd.axle.ratio * cd.gears[this.gear]!.ratio * RPM_PER_RAD_S);
          this.to('pull');
        }
        break;
      }
      case 'brake':
        this.want = 0;
        if (this.phaseTime >= 0.3) load.command({ kind: 'vehicle', action: 'brake', value: o.brake });
        if (o.downshift && this.gear > 1 && control.phase === 'engaged' && control.gearIn(solver) === this.gearName(this.gear)) {
          const lower = cd.gears[this.gear - 1]!;
          const wheel = cd.driven.reduce((sum, i) => sum + load.vehicle.bus.omega[i]!, 0) / cd.driven.length;
          if (wheel * cd.axle.ratio * lower.ratio * RPM_PER_RAD_S < DOWN_SHARE * o.shiftRpm) {
            this.downshifts.push({ shift: `${this.gearName(this.gear)}→${lower.name}`, t: this.time });
            this.gear--;
            command(lower.name);
          }
        }
        if (this.phaseTime > 0.3 && v < 0.01) {
          command('N');
          load.command({ kind: 'vehicle', action: 'brake', value: 0.2 });
          this.to('stopped');
        }
        break;
      case 'stopped':
        this.want = 0;
        if (this.phaseTime >= o.endIdleS) this.to('done');
        break;
      case 'done':
        break;
    }
    sim.pedal += (this.want - sim.pedal) * Math.min(1, dt / FOOT_S);
    this.feel(dt);
    this.phaseTime += dt;
    this.time = Seconds(this.time + dt);
  }
}

/** Steps engine and car through the story at dt without sound; `each` sees every step. */
export function runStory(story: DriveStory, dt: Seconds, maxS = 90, each?: () => void): void {
  while (!story.done && story.time < maxS) {
    story.drive(dt);
    story.sim.step(dt);
    each?.();
  }
}
