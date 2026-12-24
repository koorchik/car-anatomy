// The dual-clutch box in a car (the owner's 718 Cayman GT4 with its PDK): the box's own control unit over the manual
// control's pull-away and stop, as the automated manual's actuator (amt.ts) is. A dual-clutch box has no clutch pedal and
// no lever the driver moves through neutral; what it shares with the manual box is the launch: a gear's clutch slips to
// hold the engine at the pull-away speed until it locks, and lets go near idle so the car stops without stalling. So:
//   - ManualControl keeps the car at a standstill, the pull-away, the stop, neutral and reverse. Its gears are the
//     box's sleeves, each with its side's clutch (ManualGear.clutch), so the clutch it works is the gear's own;
//   - between two forward gears on the move the shift is DctControl's (dct.ts, the dct page's lab): with the target
//     waiting on the free side a swap of the clutches, the torque phase and the inertia phase, without a break in the
//     drive; a target that does not wait has its sleeve put in first, one on the same side goes through the gear
//     between;
//   - DctControl keeps the gear it expects next waiting on the free side (pre-selection): the next one up under power,
//     the next one down with the foot off the pedal or on the brake.
// What the box does beyond the lab's shift under power [estimates of ours, after research §8]:
//   - a shift with the engine dragging (the foot off) lets the offgoing clutch go at once and the oncoming one brings
//     the engine to its new speed (release 'early'), and a downshift blips the throttle until the engine reaches the
//     lower gear's speed (BLIP_BAND, BLIP_LEAD_S, as amt.ts);
//   - a downshift the engine could not take below its rev limit is refused, as the PDK's unit refuses it;
//   - in either mode the box shifts down before the engine lugs (LUG_SHARE of idle);
//   - in the automatic mode (`auto`, the PDK's D) the box picks the gear by the shift map control/automatic.ts derives
//     from the engine's full-load curve (shiftMap). It goes up at whichever comes first: the road's speed, or the
//     engine's own speed at the map's line once it has held it for a moment. The tyres that drive always slip a little,
//     so at a floored pedal the engine can be on its limiter before the road is at the line, and the road alone would
//     then never call the next gear. Wheels that spin are waited out for longer, and they never take the box past the
//     gears the map uses at this speed of the road, so a start on snow does not run it up to its top gear (engineCalls).
//     It goes down only when the road and the driven wheels are both under the line: the engine that called the gear
//     does not lose it to the road in the next step. In the manual mode (M, the paddles) the visitor picks the gear, and
//     the box holds it up to the rev limit, as the PDK of a GT car does. A driver in the load (the straight's run, the
//     lap's driver) holds the lever in both: the map waits.
// Plain numbers, no allocation per step, no text: it steps on the audio thread inside VehicleLoad.

import type { CrankInput, EngineRequest } from '../../engine/load.ts';
import type { State } from '../../shared/state.ts';
import { type CrankNm, type CrankRadPerS, type CrankRpm, type Metres, type MetresPerS, type MetresPerS2, RAD_S_PER_RPM, Seconds } from '../../shared/units.ts';
import type { WheelBus } from '../../vehicle/wheel-bus.ts';
import { WHEELS } from '../../vehicle/wheel-bus.ts';
import { LOCKED, type DrivetrainSolver } from '../solver.ts';
import { LIMIT_MARGIN_RPM, mapAt, type ShiftMap } from './automatic.ts';
import { DCT_TUNING, DctControl, type DctControlSpec } from './dct.ts';
import type { DriveModeSpec } from './drive-mode.ts';
import type { ManualControl } from './manual.ts';

/** What the audio thread gets (car-load.ts): the box's control data, which manual gear each of its gears is, the map. */
export interface DctCarSpec extends DctControlSpec {
  /** The manual control's gear of each of the box's gears: the forward ones in order, then reverse. */
  manual: number[];
  /** Upshift and downshift lines of the automatic mode, road speeds of the driven wheels (shiftMap). */
  map: ShiftMap;
  /**
   * Rolling radius of the driven tyres, m, behind the differential case; from an output shaft ahead of the final drive,
   * the way the car goes per radian of that shaft, negative where it turns against the crank.
   */
  radiusM: Metres;
  /**
   * The undriven wheels (WheelBus slots) and their rolling radius, m: the road speed the map reads, as the box's unit
   * takes it from the wheel speed sensors, so driven wheels spinning up do not call for an upshift. Null with both
   * axles driven, where no wheel shows the road: the map then reads the car's speed, as the units of its brakes and its
   * coupling reckon it.
   */
  roadWheels: [number, number] | null;
  roadRadiusM: Metres;
  idleRpm: CrankRpm;
  limitRpm: CrankRpm;
  /** Engine torque under which a shift is a power-off one, N·m [estimate]. */
  powerOffNm: CrankNm;
}

/**
 * A downshift blips the throttle until the engine is within this share of the new gear's speed, looking ahead (amt.ts).
 * @source gearboxes/dct-in-car
 */
const BLIP_BAND = 0.03;
/** @source gearboxes/dct-in-car */
const BLIP_LEAD_S = 0.05;
/** Below this share of idle in a gear above first the box shifts down in either mode [estimate]. @source gearboxes/dct-in-car */
const LUG_SHARE = 1.4;
/** The car moves forward above this road speed, m/s: the box shifts on the move only. @source gearboxes/dct-in-car */
const MOVING = 0.5;
/**
 * The engine calls the next gear after this long at the map's line, s [estimate]: several times the swing of the
 * driveline, and short enough that the engine does not sit on its limiter.
 * @source gearboxes/dct-in-car
 */
export const REVS_HOLD_S = Seconds(0.5);
/**
 * The wait begins this far past the line, rpm [estimate]: halfway from a floored pedal's line to the limiter. A car that
 * has reached its top speed just short of the limiter keeps the gear it reached it in: the 718 does its 300 km/h in sixth,
 * and seventh would not hold it.
 * @source gearboxes/dct-in-car
 */
const CALL_RISE_RPM = LIMIT_MARGIN_RPM / 2;
/**
 * And after this long while the driven wheels spin, s [estimate]: most of a start's wheelspin is over by then. They spin
 * once the road is under the line at which the map would take the next gear back.
 * @source gearboxes/dct-in-car
 */
export const SPIN_HOLD_S = Seconds(0.75);
/** The foot is off below this pedal, and on above this one: the pre-selection follows it with this hysteresis. @source gearboxes/dct-in-car */
const FOOT_OFF = 0.05;
/** @source gearboxes/dct-in-car */
const FOOT_ON = 0.15;


export class DctDrive {
  readonly spec: DctCarSpec;
  /** The box's own control of the shift and of the free side. */
  readonly tcu: DctControl;
  /** The automatic mode (D): the box picks the gear; off, the visitor's paddles do (M). */
  auto = true;
  /** The drive mode (drive-mode.ts), null on a car without modes: VehicleLoad sets it (setMode) and carries it across threads. */
  mode: DriveModeSpec | null = null;
  /** The throttle a downshift asks for on the coming step, 0 none. */
  blip = 0;
  /** Engine speed on the last step, rad/s, and how fast it rose over it, rad/s², for the blip's look ahead. */
  private lastOmega = 0;
  private rising = 0;
  /** For how long the engine has been at the map's line for the next gear, s: it runs back while the engine is under it. */
  private called = 0;
  /** The free side waits for the next gear down (true) or up. */
  private down = false;
  private readonly request: EngineRequest = {};
  /** The box's gear of each manual gear, −1 for the manual control's gears the box has not (none). */
  private readonly ofManual: Int32Array;
  /** The odd and the even clutch, element indices. */
  readonly clutches: readonly [number, number];

  constructor(spec: DctCarSpec) {
    this.spec = spec;
    this.tcu = new DctControl(spec);
    const n = Math.max(0, ...spec.manual) + 1;
    this.ofManual = new Int32Array(n).fill(-1);
    spec.manual.forEach((m, i) => (this.ofManual[m] = i));
    const sideClutch = (side: 0 | 1): number => [...spec.gears, spec.reverse].find((g) => g.side === side)!.clutch;
    this.clutches = [sideClutch(0), sideClutch(1)];
  }

  /** A shift of the box runs: it has the clutches, the sleeves and the engine's torque. */
  get active(): boolean {
    return this.tcu.phase !== 'engaged';
  }

  /** Takes a drive mode's map and the pace of its swaps; null: the car's own. */
  setMode(mode: DriveModeSpec | null): void {
    this.mode = mode;
    const time = mode?.shift.time ?? 1;
    for (const k of ['torqueS', 'inertiaS', 'downInertiaS'] as const) this.tcu.tuning[k] = (DCT_TUNING[k] * time) as Seconds;
  }

  private get map(): ShiftMap {
    return this.mode?.map ?? this.spec.map;
  }

  /**
   * The pedal the upshift goes by. A mode that holds the gear in a corner holds it as far as the floored pedal's shift:
   * past it the engine would hang on its limiter.
   */
  private upPedal(pedal: number, ay: number): number {
    const corner = this.mode?.shift.cornerMs2 ?? null;
    return corner !== null && Math.abs(ay) > corner ? 1 : pedal;
  }

  /** The engine speeds at which the automatic mode leaves the gear in at this pedal and side pull, rpm, up and down; NaN for none. */
  shiftRpm(m: ManualControl, pedal: number, ay: MetresPerS2, out: { upRpm: CrankRpm; downRpm: CrankRpm }): void {
    const g = this.boxGear(m.sleeve);
    const on = this.auto && g >= 0 && g < this.forward;
    const { map } = this;
    const rpm = on ? this.spec.gears[g]!.ratio / this.spec.radiusM / RAD_S_PER_RPM : 0;
    out.upRpm = (on && g < this.top ? mapAt(map, map.up[g]!, this.upPedal(pedal, ay)) * rpm : Number.NaN) as CrankRpm;
    out.downRpm = (on && g > 0 ? mapAt(map, map.down[g - 1]!, pedal) * rpm : Number.NaN) as CrankRpm;
  }

  /** The highest gear the automatic mode takes. */
  private get top(): number {
    return Math.min(this.forward, this.mode?.shift.topGear ?? this.forward) - 1;
  }

  /** The box's gear of a manual gear index, −1 for neutral. */
  private boxGear(manual: number): number {
    return manual < 0 || manual >= this.ofManual.length ? -1 : this.ofManual[manual]!;
  }

  /** The forward gears' count: the box's gear index of reverse. */
  private get forward(): number {
    return this.spec.gears.length;
  }

  /**
   * Sets the clutches, the sleeves and the brakes for the coming step. `leverHeld`: a driver in the load works the lever
   * (the straight's run, the lap's driver), so the automatic mode leaves the gear to it. `foot`: the throttle of whoever
   * drives, 0–1, which such a driver asks for past the visitor's pedal; the gear that waits goes by it. `ay`: how hard the
   * car pulls sideways, m/s², for a drive mode that holds its gear in a corner. `speed`: the car's, for a box whose wheels
   * are all driven (DctCarSpec.roadWheels).
   */
  step(m: ManualControl, s: DrivetrainSolver, bus: WheelBus, input: CrankInput, dt: Seconds, leverHeld: boolean, speed: MetresPerS, foot = input.pedal, ay = 0): void {
    const tcu = this.tcu;
    const sp = this.spec;
    const G = this.forward;
    const omegaOut = s.memberSpeed(sp.output);
    const road = sp.roadWheels;
    const v = road ? ((bus.omega[road[0]]! + bus.omega[road[1]]!) / 2) * sp.roadRadiusM : speed;
    const moving = omegaOut * sp.radiusM > MOVING;
    if (!this.active) {
      const inGear = this.boxGear(m.sleeve);
      const g = inGear >= 0 && inGear < G ? sp.gears[inGear]! : null;
      const held = !!g && s.state[g.synchro] === LOCKED && s.state[g.clutch] === LOCKED;
      const cruising = held && m.phase === 'engaged' && m.clamp >= 1 && moving && input.state === 'running';
      if (cruising && !leverHeld && (this.auto || inGear > 0)) this.choose(m, input, v, inGear, omegaOut, ay, dt);
      else this.called = 0;
      if (cruising) this.refuseOverRev(m, omegaOut);
      const target = this.boxGear(m.target);
      if (cruising && target >= 0 && target < G && target !== inGear) {
        // A shift on the move: the box's, under power or with the foot off.
        tcu.adopt(inGear);
        tcu.tuning.release = input.engineNm > sp.powerOffNm ? 'zero' : 'early';
        tcu.request(s, target, input.engineNm);
      } else {
        this.beside(m, s, bus, input, dt, inGear, foot);
        this.feel(input.omega, dt);
        this.plan(s, input.omega);
        return;
      }
    }
    // The shift: the box has everything but the brakes; the drive is not broken, so the manual control reads engaged.
    tcu.step(s, input.engineNm, dt);
    m.sleeve = this.spec.manual[tcu.gear] ?? m.sleeve;
    m.phase = 'engaged';
    m.clamp = 1;
    for (let i = 0; i < WHEELS; i++) bus.brakeNm[i] = m.brake * m.spec.brakeNm[i]!;
    this.feel(input.omega, dt);
    this.plan(s, input.omega);
  }

  private feel(omega: number, dt: number): void {
    this.rising = Math.max(0, (omega - this.lastOmega) / dt);
    this.lastOmega = omega;
  }

  /**
   * Between shifts: the manual control works the gear in (the pull-away, the stop, a gear chosen at a standstill), and
   * the box keeps the free side: no sleeve there on the side of the gear the lever goes to, and the gear it expects next
   * waiting while a forward gear holds.
   */
  private beside(m: ManualControl, s: DrivetrainSolver, bus: WheelBus, input: CrankInput, dt: number, inGear: number, foot: number): void {
    const tcu = this.tcu;
    const sp = this.spec;
    const G = this.forward;
    const target = this.boxGear(m.target);
    const sideOf = (i: number): number => (i < 0 ? -1 : i >= G ? sp.reverse.side : sp.gears[i]!.side);
    const free = tcu.waiting >= 0 ? tcu.waiting : tcu.enteringGear;
    // A sleeve on the free side may not share an input shaft with the gear the lever goes to: two gears on one shaft
    // lock it. The lever's own gear waiting there is fine: the manual control takes it as its own.
    if (free >= 0 && ((target >= 0 && target !== free && sideOf(target) === sideOf(free)) || (inGear >= 0 && inGear !== free && sideOf(inGear) === sideOf(free)))) tcu.clearFree(s);
    if (target >= 0 && target === tcu.waiting && m.sleeve !== target) tcu.waiting = -1;
    // In neutral nothing waits: the manual control closes its clutch there, which with a sleeve in on the free side
    // would put that gear in.
    if (m.target < 0 && free >= 0) tcu.clearFree(s);
    m.step(s, bus, input, dt as Seconds);
    const now = this.boxGear(m.sleeve);
    const holds = now >= 0 && now < G && s.state[sp.gears[now]!.synchro] === LOCKED && m.target === m.sleeve;
    tcu.adopt(holds ? now : -1);
    if (!holds) {
      tcu.want = -1;
      return;
    }
    // The gear expected next waits on the free side: down with the foot off or on the brake, up under power.
    if (foot >= FOOT_ON && m.brake === 0) this.down = false;
    else if (foot <= FOOT_OFF) this.down = true;
    // Never one the mode's automatic control leaves out: the paddles may still ask for it.
    const last = this.auto ? this.top : G - 1;
    const want = this.down ? (now > 0 ? now - 1 : now + 1) : now < last ? now + 1 : now - 1;
    tcu.want = want >= 0 && want < G ? want : -1;
    tcu.step(s, input.engineNm, dt as Seconds);
  }

  /** The automatic mode's gear, and the lug guard of both: the target the lever gets. */
  private choose(m: ManualControl, input: CrankInput, v: number, g: number, omegaOut: number, ay: number, dt: number): void {
    const sp = this.spec;
    let want = g;
    if (this.auto) {
      const { map, top } = this;
      const pedal = input.pedal;
      // The road's speed the driven wheels stand for: the map's lines read against the engine's own speed in the gear.
      const driven = omegaOut * sp.radiusM;
      while (want > 0 && Math.max(v, driven) < mapAt(map, map.down[want - 1]!, pedal)) want--;
      const upAt = this.upPedal(pedal, ay);
      if (want === g) while (want < top && v >= mapAt(map, map.up[want]!, upAt)) want++;
      if (this.engineCalls(g, v, driven, upAt, dt) && want === g) want = g + 1;
      // Out of a gear the mode leaves out, once the one below can take the speed.
      if (want === g && g > top && omegaOut * sp.gears[top]!.ratio < map.fullRpm[top]! * RAD_S_PER_RPM) want = top;
    } else if (g > 0 && input.omega < LUG_SHARE * sp.idleRpm * RAD_S_PER_RPM) {
      want = g - 1;
    }
    if (want !== g) {
      m.target = sp.manual[want]!;
      this.called = 0;
    }
  }

  /**
   * The engine's own call for the gear after g: it went past the map's line and has held the line for a moment since,
   * longer while the driven wheels spin; and the next gear is one the car's own map uses at this speed of the road, if
   * only at the lightest pedal.
   */
  private engineCalls(g: number, v: number, driven: number, pedal: number, dt: number): boolean {
    const { map } = this;
    if (g >= this.top) return false;
    const rise = this.called > 0 ? 0 : (CALL_RISE_RPM * RAD_S_PER_RPM * this.spec.radiusM) / this.spec.gears[g]!.ratio;
    const on = driven >= mapAt(map, map.up[g]!, pedal) + rise;
    this.called = Math.min(SPIN_HOLD_S, Math.max(0, this.called + (on ? dt : -dt)));
    const spins = v < mapAt(map, map.down[g]!, pedal);
    return on && v >= this.spec.map.up[g]![0]! && this.called >= (spins ? SPIN_HOLD_S : REVS_HOLD_S);
  }

  /** A downshift on the move whose gear would turn the engine past its limit stays a request the box refuses. */
  private refuseOverRev(m: ManualControl, omegaOut: number): void {
    const t = this.boxGear(m.target);
    const g = this.boxGear(m.sleeve);
    const G = this.forward;
    if (t < 0 || g < 0 || t >= G || g >= G || t >= g) return;
    if (Math.abs(omegaOut * this.spec.gears[t]!.ratio) > this.spec.limitRpm * RAD_S_PER_RPM) m.target = m.sleeve;
  }

  /**
   * The engine request for the coming step while a shift runs, or null: the upshift's torque cut (DctControl.maxNm)
   * and a downshift's blip. VehicleLoad lays it over a driver's request.
   */
  engineRequest(): EngineRequest | null {
    const r = this.request;
    return r.throttle !== undefined || r.maxNm !== undefined ? r : null;
  }

  /** Works out engineRequest() for the step after this one, from the state this step left (also after a restore). */
  plan(s: DrivetrainSolver, omega: CrankRadPerS): void {
    const r = this.request;
    const tcu = this.tcu;
    r.throttle = undefined;
    r.maxNm = undefined;
    this.blip = 0;
    if (!this.active) return;
    if (Number.isFinite(tcu.maxNm) && tcu.maxNm > 0) r.maxNm = tcu.maxNm as CrankNm;
    const to = tcu.gearOf(tcu.target);
    const from = tcu.gearOf(tcu.from);
    if (!to || !from || tcu.target >= tcu.from) return;
    if (tcu.phase !== 'fill' && tcu.phase !== 'down-inertia') return;
    const want = s.memberSpeed(this.spec.output) * to.ratio;
    if (omega + this.rising * BLIP_LEAD_S < want * (1 - BLIP_BAND)) {
      this.blip = 1;
      r.throttle = 1;
    }
  }

  carry(state: State): void {
    this.tcu.carry(state);
    this.auto = state.flag(this.auto);
    this.blip = state.num(this.blip);
    this.lastOmega = state.num(this.lastOmega);
    this.down = state.flag(this.down);
    this.rising = state.num(this.rising);
    this.called = state.num(this.called);
  }
}
