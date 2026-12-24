// What a page may ask of the car on the crank (vehicle-load.ts), and what each command does there. A command for something
// the car does not have is ignored. No DOM and no text.

import type { Range } from '../drivetrain/awd.ts';
import type { VectoringSplit } from '../drivetrain/control/vectoring.ts';
import type { Celsius } from '../shared/units.ts';
import { pedalShare, type CarCommand } from './car-on-crank.ts';
import { RoadChassis } from './road-chassis.ts';
import type { VehicleLoad } from './vehicle-load.ts';
import { WHEELS } from './wheel-bus.ts';

export type VehicleCommand =
  /** The road's grade is 0 on the whole chassis, whose road has slopes of its own (RoadSpec.paths). */
  | CarCommand<'vehicle'>
  | { kind: 'vehicle'; action: 'gear'; gear: string }
  /** The driver's clutch pedal, 0 released … 1 floored; it acts only with the auto clutch off. */
  | { kind: 'vehicle'; action: 'clutch'; pedal: number }
  | { kind: 'vehicle'; action: 'autoClutch'; on: boolean }
  /** Rev matching: the control blips the throttle for a gear that needs the engine faster (stage K3b). */
  | { kind: 'vehicle'; action: 'revMatch'; on: boolean }
  /** A box with an automated manual (ManualSpec.amt): the actuator shifts (on) or the driver does (stage K17b). */
  | { kind: 'vehicle'; action: 'amt'; on: boolean }
  /** A dual-clutch box (ManualSpec.dct): the box picks the gear by its map (on, D) or the paddles do (off, M). */
  | { kind: 'vehicle'; action: 'dctAuto'; on: boolean }
  /** The drive mode by its id (VehicleLoadSpec.modes). Ignored on a car without it. */
  | { kind: 'vehicle'; action: 'driveMode'; mode: string }
  /** Demonstration 5's switch: the same box with its teeth cut straight, for the whine only (gear-whine.ts). */
  | { kind: 'vehicle'; action: 'teeth'; spur: boolean }
  /** One wheel's own brake, 0…1 of its floored torque, on top of the pedal (the lift's differential demonstration). */
  | { kind: 'vehicle'; action: 'wheelBrake'; wheel: number; value: number }
  /** The straight's standing start and stop (launch-driver.ts): on starts it from a standstill, off gives the car back. */
  | { kind: 'vehicle'; action: 'launch'; on: boolean }
  /** The lap driver's pace, a share of the canonical lap's speed (PACE_RANGE). */
  | { kind: 'vehicle'; action: 'pace'; value: number }
  /** The lap driver takes the lever back (true), or leaves it to the visitor (false). */
  | { kind: 'vehicle'; action: 'lapGears'; driver: boolean }
  /** The transfer case's range: it changes once the car stands (control/driveline.ts). Ignored on a car without one. */
  | { kind: 'vehicle'; action: 'range'; range: Range }
  /** The driver's centre lock. Ignored on a car without one, as the next two are. */
  | { kind: 'vehicle'; action: 'centreLock'; locked: boolean }
  /** The set centre clutch's level (the DCCD's dial), 0 open … 1 at its capacity. */
  | { kind: 'vehicle'; action: 'centreClutch'; level: number }
  /** The part-time dog that ties the second axle to the driven one: it goes in once their shafts turn alike. */
  | { kind: 'vehicle'; action: 'axleDog'; engaged: boolean }
  /** The brakes that work for the driveline (control/brakes.ts): the EDL and the vectoring, each on or off. Ignored on a car without them. */
  | { kind: 'vehicle'; action: 'brakeControl'; edl: boolean; vectoring: boolean }
  /** A twin clutch's split set from outside (control/vectoring.ts), null for its control's own law. Ignored on a car without one. */
  | { kind: 'vehicle'; action: 'sideSplit'; split: VectoringSplit | null }
  /** The car's own brakes keep the temperature they started with (on), or heat from there (off). Ignored on a car without them. */
  | { kind: 'vehicle'; action: 'brakesCold'; on: boolean }
  /** The stability and the traction control (src/brakes/aids.ts) on or off. Ignored on a car without them. */
  | { kind: 'vehicle'; action: 'esp'; on: boolean }
  /** The tyres warm and cool in this weather (on), or keep one friction (off): CarHeat.weather. Ignored on a car without VehicleLoadSpec.heat. */
  | { kind: 'vehicle'; action: 'tyreHeat'; on: boolean; air: Celsius; road: Celsius };

/** @source gearboxes/numerics */
export function takeCommand(load: VehicleLoad, cmd: VehicleCommand): void {
  const { control: c, lap } = load;
  // A dual-clutch box has no clutch pedal: the box works its clutches itself.
  if (load.dct && (cmd.action === 'clutch' || cmd.action === 'autoClutch')) return;
  // The visitor's own lever, clutch or brake ends the straight's run: the car is theirs again.
  if (load.launch?.on && (cmd.action === 'gear' || cmd.action === 'clutch' || cmd.action === 'autoClutch' || (cmd.action === 'brake' && cmd.value > 0))) load.launch.stop(c);
  // On the lap the driver keeps the brake: the visitor's goes over it (lap-driver.ts), and their gear takes the lever.
  if (lap && cmd.action === 'brake') {
    lap.visitorBrake = pedalShare(cmd.value);
    return;
  }
  if (lap && cmd.action === 'gear') lap.ownGears = false;
  switch (cmd.action) {
    case 'pace':
      lap?.setPace(cmd.value);
      break;
    case 'lapGears':
      if (lap) lap.ownGears = cmd.driver;
      break;
    case 'gear': {
      const i = c.gearIndex(cmd.gear);
      if (i !== undefined) c.target = i;
      break;
    }
    case 'clutch':
      c.pedal = pedalShare(cmd.pedal);
      break;
    case 'autoClutch':
      c.autoClutch = cmd.on;
      break;
    case 'revMatch':
      c.revMatch = cmd.on;
      if (!cmd.on) c.blip = 0;
      break;
    case 'amt':
      load.amt?.setOn(cmd.on);
      break;
    case 'dctAuto':
      if (load.dct) load.dct.auto = cmd.on;
      break;
    case 'driveMode': {
      const i = load.spec.modes?.findIndex((m) => m.id === cmd.mode) ?? -1;
      if (i >= 0) load.takeMode(i);
      break;
    }
    case 'brake':
      c.brake = pedalShare(cmd.value);
      break;
    case 'teeth':
      if (load.whine) load.whine.spur = cmd.spur;
      break;
    case 'wheelBrake':
      if (cmd.wheel >= 0 && cmd.wheel < WHEELS) load.wheelBrake[cmd.wheel] = pedalShare(cmd.value);
      break;
    case 'launch':
      if (!load.launch) break;
      if (cmd.on && Math.abs(load.chassis.v) < 0.1) load.launch.start(c);
      else if (!cmd.on) load.launch.stop(c);
      break;
    case 'range':
      load.driveline?.setRange(cmd.range);
      break;
    case 'centreLock':
      load.driveline?.setLock(cmd.locked);
      break;
    case 'centreClutch':
      load.driveline?.setClutchLevel(cmd.level);
      break;
    case 'axleDog':
      load.driveline?.setDog(cmd.engaged);
      break;
    case 'brakeControl':
      load.driveline?.setBrakes(cmd.edl, cmd.vectoring);
      break;
    case 'sideSplit':
      load.driveline?.setSplit(cmd.split);
      break;
    case 'brakesCold':
      if (load.brakes) load.brakes.coldOnly = cmd.on;
      break;
    case 'esp':
      if (load.brakes?.aids) load.brakes.aids.on = cmd.on;
      break;
    case 'tyreHeat':
      load.heat?.weather(cmd.on, cmd.air, cmd.road);
      break;
    case 'road': {
      const { chassis } = load;
      if (chassis instanceof RoadChassis) {
        if (cmd.gradeRad !== 0) throw new Error('vehicle: the whole chassis has no grade to take, only the slopes of its paths');
      } else chassis.gradeRad = cmd.gradeRad;
      if (cmd.surfaceMu.some((mu, i) => mu !== chassis.surfaceMu[i])) load.driveline?.coupling?.forgetRoad();
      chassis.surfaceMu.set(cmd.surfaceMu);
      break;
    }
  }
}
