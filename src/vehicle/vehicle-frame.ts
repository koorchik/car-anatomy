// What a page shows of the car on the crank (stage K3a): the dash's figures and the angles the 3D and the inset turn
// by. VehicleLoad.frame() fills it on whichever thread steps the car; the worklet sends it in every report and Drive
// continues its angles to the frame by their speeds, as it does the crank's (DriveSnapshot.vehicle). Plain numbers and
// typed arrays, for postMessage. No DOM and no text.

import type { LiveBrakesFrame } from '../brakes/live.ts';
import type { DrivelineFrame } from '../drivetrain/control/driveline.ts';
import type { CarHeatFrame } from '../tyres/car-heat.ts';
import type { ShiftPhase } from '../drivetrain/control/manual.ts';
import type { LapDriverPhase } from './lap-driver.ts';
import type { LaunchPhase } from './launch-driver.ts';
import { RoadChassis, newBodyPose, type BodyPose } from './road-chassis.ts';
import type { VehicleLoad } from './vehicle-load.ts';
import { WHEELS } from './wheel-bus.ts';

export interface VehicleFrame {
  kind: 'vehicle';
  /** Road speed, m/s, distance, m, and the body's acceleration along the road, m/s². */
  speed: number;
  distance: number;
  accel: number;
  /** Seconds the car has been on the crank, by the simulation's clock (VehicleLoad.time). */
  time: number;
  /** The gear that holds ('N' while none does), the one the lever asks for, and the one whose sleeve is pushed in. */
  gear: string;
  selected: string;
  lever: string;
  shift: ShiftPhase;
  /** Clutch clamp share 0…1 and its slip, rad/s; brake pedal 0…1. */
  clutch: number;
  clutchSlip: number;
  brake: number;
  /** Clutch plate temperature, °C, and the heat it has taken since the car was put on the crank, J (stage K3b). */
  clutchC: number;
  clutchJ: number;
  /** Drive torque on the driven hubs together, N·m, and the throttle the rev matching asks for, 0 none. */
  driveNm: number;
  blip: number;
  /**
   * The synchroniser the lever pushes toward (stage K4): its crunch pitch, Hz, 0 while it does not crunch, and the
   * crunches since the car was put on the crank.
   */
  crunchHz: number;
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
  mode?: { id: string; upRpm: number; downRpm: number };
  /** The straight's run (launch-driver.ts), on a car that has one: its phase, 'off' while the visitor drives. */
  launch?: LaunchPhase;
  /** The straight's stopwatch (straight-clock.ts): 0–100 km/h, s, and 100–0 km/h, s and m; NaN until done. */
  straight?: { to100: number; stopS: number; stopM: number };
  /** The lap's driver (lap-driver.ts, stage C6b), on a car on the test circuit. */
  lap?: LapFrame;
}

/** The lap as the dash shows it. Times in s, NaN until known; distances in m. */
export interface LapFrame {
  /** Distance along the lap, and off the line (positive to the right). */
  s: number;
  offset: number;
  laps: number;
  /** The lap under way so far, the last and the best. */
  lapTime: number;
  last: number;
  best: number;
  /** The farthest off the line on the last lap. */
  wideLast: number;
  pace: number;
  /** The driver works the lever (false: the visitor took it), and what the driver is doing. */
  ownGears: boolean;
  phase: LapDriverPhase;
  /** The share of the plan's braking the driver still counts on; under 1 the brakes gave too little, and it brakes earlier. */
  braking: number;
  /** The mean share of their friction the driver counts on the tyres for (heat, src/tyres/car-heat.ts); 1 on tyres that do not warm. */
  tyres: number;
  /** The driver's plan's lap time and the canonical lap's over the pace. */
  plan: number;
  predicted: number;
  /**
   * The last lap against L2 (lap-split.ts, stage C6c), s, NaN unless it was a flying lap: L2's lap time, and the
   * difference put down to the shifts, the driver off the limit, and the chassis and tyre dynamics.
   */
  l2: number;
  splitShift: number;
  splitOffLimit: number;
  splitChassis: number;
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
  turbineRpm: number;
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
  const bus = vehicle.bus;
  const gears = control.spec.gears;
  const f: VehicleFrame =
    into && into.phi.length === s.phi.length
      ? into
      : {
          kind: 'vehicle',
          speed: 0,
          distance: 0,
          accel: 0,
          time: 0,
          gear: 'N',
          selected: 'N',
          lever: 'N',
          shift: 'engaged',
          clutch: 0,
          clutchSlip: 0,
          brake: 0,
          clutchC: 0,
          clutchJ: 0,
          driveNm: 0,
          blip: 0,
          crunchHz: 0,
          crunches: 0,
          wheelAngle: new Float64Array(WHEELS),
          wheelOmega: new Float64Array(WHEELS),
          wheelRadius: new Float64Array(WHEELS),
          phi: new Float64Array(s.phi.length),
          phiDot: new Float64Array(s.phi.length),
        };
  f.speed = chassis.v;
  f.distance = chassis.x;
  f.accel = chassis.ax;
  f.time = load.time;
  f.gear = control.gearIn(s);
  f.selected = control.target < 0 ? 'N' : gears[control.target]!.name;
  f.lever = control.sleeve < 0 ? 'N' : gears[control.sleeve]!.name;
  f.shift = control.phase;
  f.clutch = control.clamp;
  const clutch = control.activeClutch;
  f.clutchSlip = s.slip[clutch]!;
  f.brake = control.brake;
  f.clutchC = s.temperature[clutch]!;
  f.clutchJ = s.energy[clutch]!;
  let drive = 0;
  for (let i = 0; i < WHEELS; i++) drive += bus.driveNm[i]!;
  f.driveNm = drive;
  f.blip = load.dct ? Math.max(control.blip, load.dct.blip) : control.blip;
  f.crunchHz = control.synchro.sound.crunchHz;
  f.crunches = control.synchro.crunches;
  f.wheelAngle.set(bus.angle.subarray(0, WHEELS));
  f.wheelOmega.set(bus.omega.subarray(0, WHEELS));
  f.wheelRadius.set(bus.rEff.subarray(0, WHEELS));
  f.phi.set(s.phi);
  f.phiDot.set(s.phiDot);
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
    const m = (f.mode ??= { id: mode.id, upRpm: Number.NaN, downRpm: Number.NaN });
    m.id = mode.id;
    m.upRpm = m.downRpm = Number.NaN;
    if (!load.leverHeld) dct?.shiftRpm(control, load.pedalNow, load.sideways, m);
  }
  if (load.driveline) f.driveline = load.driveline.frame(s, f.driveline);
  if (load.brakes) f.brakes = load.brakes.frame(f.brakes);
  const { heat } = load;
  if (heat) f.tyres = heat.frame(f.tyres);
  const clock = load.clock;
  if (clock) {
    const st = (f.straight ??= { to100: Number.NaN, stopS: Number.NaN, stopM: Number.NaN });
    st.to100 = clock.to100;
    st.stopS = clock.stopS;
    st.stopM = clock.stopM;
  }
  const lap = load.lap;
  if (lap) {
    const l = (f.lap ??= { s: 0, offset: 0, laps: 0, lapTime: Number.NaN, last: Number.NaN, best: Number.NaN, wideLast: Number.NaN, pace: 0, ownGears: true, phase: 'idle', braking: 1, tyres: 1, plan: 0, predicted: 0, l2: 0, splitShift: Number.NaN, splitOffLimit: Number.NaN, splitChassis: Number.NaN });
    l.s = lap.s;
    l.offset = lap.offset;
    l.laps = lap.laps;
    l.lapTime = load.time - lap.lapStart;
    l.last = lap.lastLap;
    l.best = lap.bestLap;
    l.wideLast = lap.wideLast;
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
    l.splitShift = flying ? split.last[0]! : Number.NaN;
    l.splitOffLimit = flying ? split.last[1]! : Number.NaN;
    l.splitChassis = flying ? split.last[2]! : Number.NaN;
  }
  return f;
}
