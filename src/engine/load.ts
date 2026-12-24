// What the crank can drive: a dyno absorber now, a clutch, gearbox and car later. Described by plain data so the
// same load can be built on the audio thread and in the main-thread copy of the simulation.

import type { GearSound } from '../drivetrain/synchro.ts';
import type { VehicleFrame } from '../vehicle/vehicle-frame.ts';
import type { AutomaticCommand, AutomaticLoadSpec, AutomaticReadings, AutomaticSnapshot } from '../vehicle/automatic-load.ts';
import type { CvtCommand, CvtLoadSpec, CvtReadings, CvtSnapshot } from '../vehicle/cvt-load.ts';
import type { HybridCommand, HybridLoadSpec, HybridReadings, HybridSnapshot } from '../vehicle/hybrid-load.ts';
import type { LapTraceCommand, LapTraceReadings, LapTraceSnapshot, LapTraceSpec } from '../vehicle/lap-trace-load.ts';
import type { TyreSlip } from '../vehicle/tyre-slip.ts';
import type { VehicleCommand, VehicleLoadSpec, VehicleReadings, VehicleSnapshot } from '../vehicle/vehicle-load.ts';
import type { BikeReadings } from '../vehicle/bike-load.ts';
import type { DynoCommand, DynoReadings, DynoSnapshot, DynoSpec } from './dyno-load.ts';
import type { EngineState } from './sim.ts';

export interface CrankInput {
  /** Crank speed, rad/s. */
  omega: number;
  /** The driver's pedal 0..1, for a load whose own actuator follows it. */
  pedal: number;
  /** Engine brake torque on the previous step, N·m: what a dyno estimates from its load cell and the acceleration. */
  engineNm: number;
  /** Engine's own rotating inertia, kg·m². */
  engineInertia: number;
  state: EngineState;
}

export interface LoadTorque {
  /** Torque the load takes from the crank, N·m: positive brakes it, negative drives it. */
  torqueNm: number;
  /** d(torqueNm)/d(omega), for the semi-implicit step. Zero if unknown. */
  dTorque: number;
}

/** What a load may ask of the engine. Every field is optional; the dyno uses only the throttle. */
export interface EngineRequest {
  /** Throttle 0..1 in place of the driver's pedal. */
  throttle?: number;
  /** Ignition and fuel off for this step, as for a flat shift. */
  cutFuel?: boolean;
  /** Engine torque no higher than this, N·m, as for a torque reduction during a shift. */
  maxNm?: number;
  /**
   * The load runs the engine, as a hybrid's control does: true lights it once the load has turned it up to near idle
   * (no starter), false stops it and leaves the load to bring the crank to rest. Absent: the key and the starter
   * run the engine as before. Unlike cutFuel, false takes the engine out of 'running' for good.
   */
  ignition?: boolean;
  /** The speed the engine idles at, rpm, in place of its own: a drive mode's (drivetrain/control/drive-mode.ts). */
  idleRpm?: number;
}

/** State of the engine when a load takes hold of it, so its controllers can start without a jolt. */
export interface Engagement {
  omega: number;
  engineNm: number;
  /** Throttle that gives the engine's present charge. */
  throttle: number;
}

/**
 * Anything the crank drives.
 *
 * active() is true while the load sets its own torque. While it is false the engine runs its free path, with the
 * load's inertia added: the pedal then asks for a speed, as it does with nothing attached.
 *
 * inertia() is only what is rigidly coupled to the crank at this moment. A load with a slipping element (a clutch,
 * a torque converter) integrates the speed behind it itself and reports zero inertia for it.
 */
/** Numbers a request takes in a load's snapshot (writeRequest). @source engines/numerics */
export const REQUEST_SIZE = 3;

/**
 * The request a driver in the load leaves for the next step (launch-driver.ts, lap-driver.ts), into its snapshot at `o`:
 * the engine reads it before the driver works out a new one. NaN stands for what is not asked.
 */
export function writeRequest(r: EngineRequest, out: Float64Array, o: number): void {
  out[o] = r.throttle ?? Number.NaN;
  out[o + 1] = r.maxNm ?? Number.NaN;
  out[o + 2] = r.cutFuel ? 1 : 0;
}

export function readRequest(r: EngineRequest, from: Float64Array, o: number): void {
  const asked = (v: number): number | undefined => (Number.isNaN(v) ? undefined : v);
  r.throttle = asked(from[o]!);
  r.maxNm = asked(from[o + 1]!);
  r.cutFuel = from[o + 2] === 1 ? true : undefined;
}

export interface CrankLoad<R extends AnyLoadReadings = AnyLoadReadings> {
  active(): boolean;
  inertia(): number;
  step(input: CrankInput, dt: number): LoadTorque;
  engineRequest(): EngineRequest | null;
  command(cmd: LoadCommand): void;
  /** The engine starts driving it again: controllers start from where things are. */
  engage(state: Engagement): void;
  /** Averages since the last call, plain data for postMessage. */
  readings(): R;
  /** Longest step the load is stable at, s: the main-thread copy never steps longer (a car's drivetrain). */
  maxStepS?(): number;
  /**
   * The whole state for the hand-over between the audio thread and the main-thread copy, both ways (EngineSnapshot).
   * Every load of LoadSpec has it (createLoad), since a mute may come at any moment; only a load of a page's own that
   * never reaches the audio thread goes without.
   */
  snapshot?(): LoadSnapshot;
  restore?(s: LoadSnapshot): void;
  /**
   * What a page shows of the load now (a car's speed, gear and angles), plain data sent in every report. A new object,
   * or `into` filled in place when it is a frame of this load (the main-thread copy reuses one).
   */
  frame?(into?: LoadFrame): LoadFrame;
  /**
   * True: the crank turns with the torque of each firing and of the pistons' inertia (torque-ripple.ts, stage 18a), as a
   * dual-mass flywheel or gear rattle needs, when the torque map carries its table. Absent or false: the mean torque, as
   * before, and the angle ripples only for the sound and the picture.
   */
  wantsRipple?(): boolean;
  /** What the gears sound like on this step, for a load with gears (gear-voice.ts); the voice takes the knocks out. */
  gearSound?(): GearSound | null;
  /** How the tyres slide on this step, for a load that drives a whole car on the road (tyre-voice.ts); null: unheard. */
  tyreSlip?(): TyreSlip | null;
}

/**
 * The car on its drivetrain (stage K2c), the power-split hybrid (stage K15a), the car with an automatic (stage K12b) and
 * the CVT car (stage K14) add their kinds to these unions, and so does the engine on a replayed lap (stage C3a).
 */
export type LoadSpec = DynoSpec | VehicleLoadSpec | HybridLoadSpec | AutomaticLoadSpec | CvtLoadSpec | LapTraceSpec;
export type LoadCommand = DynoCommand | VehicleCommand | HybridCommand | AutomaticCommand | CvtCommand | LapTraceCommand;
/**
 * The dyno's readings: what a reader gets unless it names another kind (CrankReadings, LoadedCrank and
 * Drive.takeReadings default to it, so the dyno's code reads its fields directly).
 */
export type LoadReadings = DynoReadings;
/** Readings of any load; a page reads the kind it put on the crank. The motorcycle (stage K17a) runs on the main thread only. */
export type AnyLoadReadings = DynoReadings | VehicleReadings | HybridReadings | AutomaticReadings | CvtReadings | LapTraceReadings | BikeReadings;
export type LoadSnapshot = DynoSnapshot | VehicleSnapshot | HybridSnapshot | AutomaticSnapshot | CvtSnapshot | LapTraceSnapshot;
export type LoadFrame = VehicleFrame;
