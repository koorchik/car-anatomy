// What the car on the crank (vehicle-load.ts) asks of the engine: the drivers in it, its box, the rev matching, the drive
// mode and the brakes' electronics have each their say, and the engine hears one request. Allocates nothing. No DOM.

import { engineBound } from '../brakes/traction.ts';
import type { EngineRequest } from '../engine/load.ts';
import { type CrankNm, type CrankRpm, type NewtonMetres, RAD_S_PER_RPM } from '../shared/units.ts';
import type { VehicleLoad } from './vehicle-load.ts';

export class EngineAsk {
  private readonly load: VehicleLoad;
  private readonly request: EngineRequest = {};
  /** A dual-clutch box's shift request laid over a driver's. */
  private readonly merged: EngineRequest = {};
  /** The request with the drive mode's pedal and idle laid under it. */
  private readonly moded: EngineRequest = {};
  /** The request held to what the brakes' electronics allow. */
  private readonly held: EngineRequest = {};

  constructor(load: VehicleLoad) {
    this.load = load;
  }

  /** What the car asks of the engine, its torque no higher than the brakes' electronics allow (LiveBrakes.engineMax), but for an engine about to stall. */
  now(): EngineRequest | null {
    const { load } = this;
    const own = this.driversRequest();
    const bound = load.brakes?.engineMax ?? Number.POSITIVE_INFINITY;
    if (bound === Number.POSITIVE_INFINITY) return own;
    const most = engineBound(bound as NewtonMetres, load.crankSpeed / RAD_S_PER_RPM, own?.idleRpm ?? load.spec.control.idleRpm);
    if (most === Number.POSITIVE_INFINITY) return own;
    const m = this.held;
    m.throttle = own?.throttle;
    m.cutFuel = own?.cutFuel;
    m.idleRpm = own?.idleRpm;
    m.maxNm = Math.min(own?.maxNm ?? most, most) as CrankNm;
    return m;
  }

  /** What a driver in the load, the box and the rev matching ask, and the drive mode under them all. */
  private driversRequest(): EngineRequest | null {
    const { load } = this;
    const own = this.controlRequest();
    const { mode } = load;
    if (!mode || (mode.pedalPower === 1 && mode.idleRaiseRpm === 0)) return own;
    const m = this.moded;
    m.throttle = own?.throttle ?? load.throttleOf(load.pedalNow);
    m.maxNm = own?.maxNm;
    m.cutFuel = own?.cutFuel;
    m.idleRpm = (load.spec.control.idleRpm + mode.idleRaiseRpm) as CrankRpm;
    return m;
  }

  /** The rev matching's blip, when it asks for more than the driver's pedal (control/manual.ts). */
  private controlRequest(): EngineRequest | null {
    const { load } = this;
    const run = load.launch?.engineRequest() ?? load.lap?.engineRequest();
    const box = load.dct?.engineRequest();
    if (box) {
      // The box's cut and blip over the driver's request: the throttle the more open, the torque the lower ceiling.
      const m = this.merged;
      const own = run?.throttle ?? load.throttleOf(load.pedalNow);
      m.throttle = box.throttle !== undefined && box.throttle > own ? box.throttle : run?.throttle;
      m.maxNm = (box.maxNm === undefined ? run?.maxNm : run?.maxNm === undefined ? box.maxNm : Math.min(box.maxNm, run.maxNm)) as CrankNm | undefined;
      m.cutFuel = run?.cutFuel;
      return m;
    }
    if (run) return run;
    const shift = load.amt?.engineRequest();
    if (shift) return shift;
    const blip = load.control.blip;
    if (!(blip > load.throttleOf(load.pedalNow))) return null;
    this.request.throttle = blip;
    return this.request;
  }
}
