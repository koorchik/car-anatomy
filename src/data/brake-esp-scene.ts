// The runs of the scene 'ESP and traction' by the car's id: a sine with dwell or a moose test with stability control on
// the car, without it or with it late (brake-stability.ts), and the gas floored on a slippery road with traction control
// or without (brake-traction.ts), each recorded by one tape (src/brakes/runs/esp-tape.ts). The requests are in brake-esp-request.ts.
// Worker, main thread, scripts and tests.

import type { EspLimits, EspRecord } from '../brakes/runs/esp-record.ts';
import { EspTape } from '../brakes/runs/esp-tape.ts';
import type { PortionedRun } from '../brakes/runs/serve.ts';
import { SineDwellRun } from '../brakes/runs/sine-dwell.ts';
import { fitUnit, type FittedUnit } from '../brakes/runs/unit-on-car.ts';
import { StabilityControl } from '../brakes/esp.ts';
import { M, Ms, Nm } from '../brakes/units.ts';
import { ElectricK2Run } from '../drive-layout/k2-electric.ts';
import { K2Run } from '../drive-layout/k2-runs.ts';
import { KmPerH, Metres } from '../shared/units.ts';
import { MooseRun } from '../suspension/moose.ts';
import type { FreeCar } from '../suspension/free-car.ts';
import type { RoadChassis } from '../vehicle/road-chassis.ts';
import { startsOnMotors, type EspAnswer, type EspSceneRequest } from './brake-esp-request.ts';
import { brakesOf } from './brake-records.ts';
import { brakeChassis } from './brake-stops.ts';
import { espMooseOf, stabilityPartsOf, steadyCornering, steeringRatio, type StabilityRequest } from './brake-stability.ts';
import { carOnBrakes, TRACTION_BEND, TRACTION_START, underWheels } from './brake-traction.ts';
import { electricDriveById } from './k2-electric.ts';
import { electricChassis } from './electric-chassis.ts';

/** How long a car that has left the moose's lanes is driven on, s [our choice]: enough to see whether it is lost. @source brakes/esp-scene */
const ONWARD_S = 1.6;
/** The moose's record begins this far before the lanes, m [our choice]. @source brakes/esp-scene */
const SHOWN_BEFORE_M = 9;

const espOf = (unit: FittedUnit | null): StabilityControl | null => unit?.unit.controllers.find((c) => c instanceof StabilityControl) ?? null;

/** A tape on a manoeuvre's car, under its unit. */
function tapeOn(car: FreeCar, unit: FittedUnit | null, characteristic: Ms, begins?: () => boolean): EspTape {
  return new EspTape(car, { characteristic, modulator: unit?.unit.modulator ?? null, esp: espOf(unit), begins });
}

function dwellRun(q: Extract<EspSceneRequest, { event: 'dwell' }>): PortionedRun<EspRecord> {
  const parts = stabilityPartsOf(q satisfies StabilityRequest);
  const ratio = steeringRatio(parts.chassis);
  const run = new SineDwellRun({ ...parts, ratio, amplitude: q.amplitude, fromMs: Ms(q.fromKmh / 3.6) });
  const tape = tapeOn(run.car, run.unit, steadyCornering(parts.chassis).characteristicMs);
  return { advance: (ms) => run.advance(ms), finish: () => tape.record({ event: 'dwell', ratio, ...run.finish() }) };
}

function mooseRun(q: Extract<EspSceneRequest, { event: 'moose' }>): PortionedRun<EspRecord> {
  const { chassis, fit, surfaceMu, plough } = stabilityPartsOf(q satisfies StabilityRequest);
  const run = new MooseRun(chassis, q.fromKmh, { onwardS: ONWARD_S });
  run.car.sim.surfaceMu.set(surfaceMu);
  run.car.plough.set(plough);
  const unit = fit ? fitUnit(run.car, fit, run.trace) : null;
  const tape = tapeOn(run.car, unit, steadyCornering(chassis).characteristicMs, () => run.car.x > -SHOWN_BEFORE_M);
  const finish = (): EspRecord => {
    const end = run.finish();
    return tape.record({ event: 'moose', end, failX: M(run.failX), track: run.track, slip: tape.slip }, true);
  };
  return { advance: (ms) => run.advance(ms), finish };
}

function limitsRun({ car, spec, surface, tyre, esp, late }: Extract<EspSceneRequest, { event: 'limits' }>): PortionedRun<EspLimits> {
  const run = espMooseOf({ car, spec, surface, tyre, esp, late });
  return { advance: (ms) => run.advance(ms), finish: () => ({ data: new Float32Array(0), limits: run.finish() }) };
}

/** Works at a run of the drivetrains, which counts its portions in steps, for about so many milliseconds. */
function worked(run: { advance(): boolean }, budgetMs: number): boolean {
  const until = performance.now() + budgetMs;
  while (!run.advance()) if (performance.now() >= until) return false;
  return true;
}

function gasRun({ car, spec, surface, place, traction }: Extract<EspSceneRequest, { event: 'gas' }>): PortionedRun<EspRecord> {
  const sides = place === 'side' ? ([surface, 'dry', surface, 'dry'] as const) : surface;
  const characteristic = steadyCornering(brakeChassis(car)).characteristicMs;
  const ran = (body: FreeCar, run: { advance(): boolean; readonly steady?: boolean }, tape: EspTape): PortionedRun<EspRecord> => ({
    advance: (ms) => worked(run, ms),
    finish() {
      while (!worked(run, 1000));
      return tape.record({ event: 'gas', speed: Ms(Math.hypot(body.u, body.v)), slip: tape.slip, steady: run.steady ?? true });
    },
  });
  if (startsOnMotors(car)) {
    const run = new ElectricK2Run(electricDriveById(car), electricChassis(car), { surfaceMu: underWheels(sides), toKmh: KmPerH(Infinity), toM: Metres(Infinity), maxS: TRACTION_START.maxS });
    const { control, chassis } = run;
    control.holdsSlip = traction;
    const tape = new EspTape(chassis.car, {
      characteristic, modulator: null, esp: null, begins: () => !Number.isNaN(run.t),
      engine: () => [Nm((control.front?.nm ?? 0) + (control.rear?.nm ?? 0)), !!(control.front?.limiting || control.rear?.limiting)],
    });
    return ran(chassis.car, run, tape);
  }
  const run = new K2Run(carOnBrakes(car, spec, traction), { ...(place === 'bend' ? TRACTION_BEND : TRACTION_START), surfaceMu: underWheels(sides) });
  const body = (run.load.chassis as RoadChassis).car;
  const { brakes } = run.load;
  const tape = new EspTape(body, {
    characteristic, modulator: brakes?.modulator ?? null, esp: null, begins: () => !Number.isNaN(run.t),
    engine: () => [brakes!.engineNm, Number.isFinite(brakes!.engineMax)],
  });
  return ran(body, run, tape);
}

/** A request's run, to be advanced. Throws for a car without an anti-lock that is asked to have a unit. */
export function espSceneRunOf(q: EspSceneRequest): PortionedRun<EspAnswer> {
  if (!brakesOf(q.car)) throw new Error(`${q.car}: no record of its brakes`);
  switch (q.event) {
    case 'dwell':
      return dwellRun(q);
    case 'moose':
      return mooseRun(q);
    case 'limits':
      return limitsRun(q);
    case 'gas':
      return gasRun(q);
  }
}
