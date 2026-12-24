// What a page shows of the car on the crank (stage K3a): the dash's figures and the angles the 3D and the inset turn
// by. VehicleLoad.frame() fills it on whichever thread steps the car; the worklet sends it in every report and Drive
// continues its angles to the frame by their speeds, as it does the crank's (DriveSnapshot.vehicle). Plain numbers and
// typed arrays, for postMessage. No DOM and no text.

import type { LiveBrakesFrame } from '../brakes/live.ts';
import type { DrivelineFrame } from '../drivetrain/control/driveline.ts';
import type { CarHeatFrame } from '../tyres/car-heat.ts';
import type { ShiftPhase } from '../drivetrain/control/manual.ts';
import type { Celsius, CrankRpm, Hertz, Joules, Metres, MetresPerS, MetresPerS2, RadPerS, Rpm, Seconds, WheelNm } from '../shared/units.ts';
import type { LapDriverPhase } from './lap-driver.ts';
import type { LaunchPhase } from '../drivetrain/launch-protocol.ts';
import { RoadChassis, newBodyPose, type BodyPose } from './road-chassis.ts';
import { blankFrame, carMotion } from './frame-motion.ts';
import type { VehicleLoad } from './vehicle-load.ts';

export interface VehicleFrame {
  kind: 'vehicle';
  /** Road speed, m/s, distance, m, and the body's acceleration along the road, m/s². */
  speed: MetresPerS;
  distance: Metres;
  accel: MetresPerS2;
  /** Seconds the car has been on the crank, by the simulation's clock (VehicleLoad.time). */
  time: Seconds;
  /** The gear that holds ('N' while none does), the one the lever asks for, and the one whose sleeve is pushed in. */
  gear: string;
  selected: string;
  lever: string;
  shift: ShiftPhase;
  /** Clutch clamp share 0…1 and its slip, rad/s; brake pedal 0…1. */
  clutch: number;
  clutchSlip: RadPerS;
  brake: number;
  /** Clutch plate temperature, °C, and the heat it has taken since the car was put on the crank, J (stage K3b). */
  clutchC: Celsius;
  clutchJ: Joules;
  /** Drive torque on the driven hubs together, N·m, and the throttle the rev matching asks for, 0 none. */
  driveNm: WheelNm;
  blip: number;
  /**
   * The synchroniser the lever pushes toward (stage K4): its crunch pitch, Hz, 0 while it does not crunch, and the
   * crunches since the car was put on the crank.
   */
  crunchHz: Hertz;
  crunches: number;
  /** Every wheel, FL, FR, RL, RR: angle, rad, unwrapped, spin, rad/s, and effective rolling radius, m. */
  wheelAngle: Float64Array;
  wheelOmega: Float64Array;
  wheelRadius: Float64Array;
  /** The drivetrain's base coordinates, rad, unwrapped, and their speeds, rad/s: a member turns by P·φ. */
  phi: Float64Array;
  phiDot: Float64Array;
  /** A car with an automatic (stage K12b, automatic-load.ts): the selector, the shift and the elements. */
  auto?: AutoFrame;
  /** A car on the whole chassis (road-chassis.ts, stage C6a): where its body is and how it leans. */
  body?: BodyPose;
  /**
   * A dual-clutch box (control/dct-car.ts): the automatic mode (D) or the paddles, the shift's phase (DctControl,
   * 'engaged' between shifts), the gear waiting on the free side, and each clutch's clamp share, K1 and K2.
   */
  dct?: { auto: boolean; phase: string; waiting: string; clutch: [number, number] };
  /**
   * A car with both axles driven (control/driveline.ts): the range, the locks, the coupling and each axle's torque; and
   * a car of either kind whose brakes work for the driveline. With one driven axle only `brake` says anything.
   */
  driveline?: DrivelineFrame;
  /** The car's own brakes, on a car that has them (src/brakes/live.ts): the discs' temperatures, the fluid, the foot. */
  brakes?: LiveBrakesFrame;
  /** The tyres' temperatures and pressures, on a car whose tyres can warm (src/tyres/car-heat.ts). */
  tyres?: CarHeatFrame;
  /**
   * The drive mode (VehicleLoadSpec.modes) by its id, and the engine speeds at which the gearbox leaves its gear at this
   * pedal, rpm: up, and down to the gear below; NaN for a gear it does not leave that way, and while the driver has the lever.
   */
  mode?: { id: string; upRpm: CrankRpm; downRpm: CrankRpm };
  /** The straight's run (launch-driver.ts), on a car that has one: its phase, 'off' while the visitor drives. */
  launch?: LaunchPhase;
  /** The straight's stopwatch (straight-clock.ts): 0–100 km/h, s, and 100–0 km/h, s and m; NaN until done. */
  straight?: { to100: Seconds; stopS: Seconds; stopM: Metres };
  /** The lap's driver (lap-driver.ts, stage C6b), on a car on the test circuit. */
  lap?: LapFrame;
}

/** The lap as the dash shows it. Times in s, NaN until known; distances in m. */
export interface LapFrame {
  /** Distance along the lap, and off the line (positive to the right). */
  s: Metres;
  offset: Metres;
  laps: number;
  /** The lap under way so far, the last and the best. */
  lapTime: Seconds;
  last: Seconds;
  best: Seconds;
  /** The farthest off the line on the last lap. */
  wideLast: Metres;
  pace: number;
  /** The driver works the lever (false: the visitor took it), and what the driver is doing. */
  ownGears: boolean;
  phase: LapDriverPhase;
  /** The share of the plan's braking the driver still counts on; under 1 the brakes gave too little, and it brakes earlier. */
  braking: number;
  /** The mean share of their friction the driver counts on the tyres for (heat, src/tyres/car-heat.ts); 1 on tyres that do not warm. */
  tyres: number;
  /** The driver's plan's lap time and the canonical lap's over the pace. */
  plan: Seconds;
  predicted: Seconds;
  /**
   * The last lap against L2 (lap-split.ts, stage C6c), s, NaN unless it was a flying lap: L2's lap time, and the
   * difference put down to the shifts, the driver off the limit, and the chassis and tyre dynamics.
   */
  l2: Seconds;
  splitShift: Seconds;
  splitOffLimit: Seconds;
  splitChassis: Seconds;
}

/** What an automatic adds to the frame: the dash's selector and shift, the 3D's turbine and closed elements. */
export interface AutoFrame {
  /** 'P', 'R', 'N', 'D' or 'M'. */
  selector: string;
  /** The shift's phase (control/automatic.ts), 'engaged' between shifts. */
  phase: string;
  /** The gear the shift comes from (the gear in, between shifts) and the one it goes to. */
  from: string;
  target: string;
  kickdown: boolean;
  turbineRpm: Rpm;
  /** The engine's torque is held back (a shift's cut, the traction control, the limiter). */
  cut: boolean;
  /** Clamp share of each clutch and brake, in AutomaticSpec.elements order. */
  elements: Float64Array;
}

/**
 * The frame of a car now: a new object, for a report that goes to another thread, or written into `into` when it is a
 * frame of the same drivetrain (the main-thread copy, every frame, allocates nothing).
 */
export function vehicleFrame(load: VehicleLoad, into?: VehicleFrame): VehicleFrame {
  const { vehicle, chassis, control } = load;
  const s = vehicle.solver;
  const gears = control.spec.gears;
  const f = into && into.phi.length === s.phi.length ? into : blankFrame(s);
  carMotion(load, f);
  f.gear = control.gearIn(s);
  f.selected = control.target < 0 ? 'N' : gears[control.target]!.name;
  f.lever = control.sleeve < 0 ? 'N' : gears[control.sleeve]!.name;
  f.shift = control.phase;
  f.clutch = control.clamp;
  const clutch = control.activeClutch;
  f.clutchSlip = s.slip[clutch]! as RadPerS;
  f.brake = control.brake;
  f.clutchC = s.temperature[clutch]! as Celsius;
  f.clutchJ = s.energy[clutch]! as Joules;
  f.blip = load.dct ? Math.max(control.blip, load.dct.blip) : control.blip;
  f.crunchHz = control.synchro.sound.crunchHz;
  f.crunches = control.synchro.crunches;
  if (chassis instanceof RoadChassis) f.body = chassis.pose(f.body ?? newBodyPose());
  if (load.launch) f.launch = load.launch.phase;
  const dct = load.dct;
  if (dct) {
    const d = (f.dct ??= { auto: true, phase: 'engaged', waiting: 'N', clutch: [0, 0] });
    d.auto = dct.auto;
    d.phase = dct.tcu.phase;
    d.waiting = dct.tcu.waiting >= 0 ? dct.tcu.gearName(dct.tcu.waiting) : 'N';
    // Each clutch's clamp share, K1 (odd) and K2 (even): what the 3D lights and the dash shows.
    d.clutch[0] = s.command[dct.clutches[0]]!;
    d.clutch[1] = s.command[dct.clutches[1]]!;
  }
  const { mode } = load;
  if (mode) {
    const m = (f.mode ??= { id: mode.id, upRpm: Number.NaN as CrankRpm, downRpm: Number.NaN as CrankRpm });
    m.id = mode.id;
    m.upRpm = m.downRpm = Number.NaN as CrankRpm;
    if (!load.leverHeld) dct?.shiftRpm(control, load.pedalNow, load.sideways, m);
  }
  if (load.driveline) f.driveline = load.driveline.frame(s, f.driveline);
  if (load.brakes) f.brakes = load.brakes.frame(f.brakes);
  const { heat } = load;
  if (heat) f.tyres = heat.frame(f.tyres);
  const clock = load.clock;
  if (clock) {
    const st = (f.straight ??= { to100: Number.NaN as Seconds, stopS: Number.NaN as Seconds, stopM: Number.NaN as Metres });
    st.to100 = clock.to100 as Seconds;
    st.stopS = clock.stopS as Seconds;
    st.stopM = clock.stopM as Metres;
  }
  const lap = load.lap;
  if (lap) {
    const l = (f.lap ??= { s: 0 as Metres, offset: 0 as Metres, laps: 0, lapTime: Number.NaN as Seconds, last: Number.NaN as Seconds, best: Number.NaN as Seconds, wideLast: Number.NaN as Metres, pace: 0, ownGears: true, phase: 'idle', braking: 1, tyres: 1, plan: 0 as Seconds, predicted: 0 as Seconds, l2: 0 as Seconds, splitShift: Number.NaN as Seconds, splitOffLimit: Number.NaN as Seconds, splitChassis: Number.NaN as Seconds });
    l.s = lap.s;
    l.offset = lap.offset;
    l.laps = lap.laps;
    l.lapTime = (load.time - lap.lapStart) as Seconds;
    l.last = lap.lastLap as Seconds;
    l.best = lap.bestLap as Seconds;
    l.wideLast = lap.wideLast as Metres;
    l.pace = lap.pace;
    l.ownGears = lap.ownGears;
    l.phase = lap.phase;
    l.braking = lap.counted;
    l.tyres = lap.tyres;
    l.plan = lap.planLapS;
    l.predicted = lap.predictedLapS;
    l.l2 = lap.spec.lapTimeS;
    const split = lap.split;
    const flying = split.lastFlying;
    l.splitShift = (flying ? split.last[0]! : Number.NaN) as Seconds;
    l.splitOffLimit = (flying ? split.last[1]! : Number.NaN) as Seconds;
    l.splitChassis = (flying ? split.last[2]! : Number.NaN) as Seconds;
  }
  return f;
}
