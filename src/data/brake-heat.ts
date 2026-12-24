// The heat runs of a car by its id: finds its brakes, tyres, engine and gears, and hands them to the runs of
// src/brakes/runs/, which know no catalogue. The worker (brake-heat-worker.ts), the script and the tests ask here.

import { changedBrakes, type BrakeChange } from '../brakes/change.ts';
import { brakeTyresOf, roadShare } from '../brakes/grip.ts';
import { descentRun, type DescentProtocol } from '../brakes/runs/descent.ts';
import { reaches, type HeatRun, type HeatRunOptions } from '../brakes/runs/heat-run.ts';
import { withBrakeLimit, type BrakeLimit } from '../brakes/lap-limit.ts';
import { hotLaps, type LapsProtocol, type Replan } from '../brakes/runs/laps.ts';
import { overrunOf, type Overrun } from '../brakes/runs/overrun.ts';
import { withLoad, type HeatCar } from '../brakes/runs/quasi.ts';
import { stopsRun, TEN_STOPS_RUN, type StopsProtocol } from '../brakes/runs/ten-stops.ts';
import type { BrakeSpec } from '../brakes/spec.ts';
import { Kg, M, Ms, N } from '../brakes/units.ts';
import { decodeDesign } from '../designer/codec.ts';
import type { Design } from '../designer/design.ts';
import { designFromSpec } from '../designer/from-spec.ts';
import { overallRatio, primaryRadius } from '../drivetrain/awd.ts';
import { primaryAxle } from '../drivetrain/awd-car.ts';
import { lapFor, lapPowertrain, testTrack } from '../lubrication/scenario.ts';
import { gripChassisFor, gripModel, onSurface } from '../suspension/lap.ts';
import { tyreRadiiM, vehicleSpec, type CarBody } from '../vehicle/car.ts';
import { simulateLap, type LapTrace } from '../vehicle/lap.ts';
import { drivingMassKg } from '../vehicle/mass.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import { TYRES, type TyreId } from '../vehicle/vehicle.ts';
import { brakesOf } from './brake-records.ts';
import { carBodyById } from './car-bodies.ts';
import { buildCarDrive } from './car-drive.ts';
import { carById } from './cars.ts';
import { DESIGN_ENGINE_PREFIX } from './design-engines.ts';
import { fourWheelDrive } from './driveline-drive.ts';
import { engineById, engineFacts } from './engines.ts';
import type { BodyCarId } from './ids.ts';

/** Which run of which car. Plain data: it goes to the worker as it is. A lap is always dry. */
export interface HeatRequest {
  car: BodyCarId;
  /** One of the car's `options` (BrakeOption.id); by default the brakes of the record itself, on the GT4 its ceramic discs. */
  option?: string | null;
  /** Brakes of a panel in place of the car's: `option` is then not read, and `change` is made on these. */
  spec?: BrakeSpec;
  tyre?: TyreId;
  surface?: SurfaceId;
  run: ({ kind: 'stops' } & Partial<StopsProtocol>) | ({ kind: 'descent' } & Partial<DescentProtocol>) | ({ kind: 'laps' } & Partial<LapsProtocol>);
  heat?: HeatRunOptions;
  /** What is changed on those brakes: discs, pads, fluid. */
  change?: BrakeChange;
  /** Load over the rear axle, kg. A lap keeps the speeds of the car without it. */
  rearLoadKg?: number;
}

/** The brakes of a car, or of one of its options. */
export function brakeSpecOf(car: BodyCarId, option: string | null = null): BrakeSpec {
  const record = brakesOf(car);
  const spec = option === null ? record?.spec : record?.options.find((o) => o.id === option)?.spec;
  if (!spec) throw new Error(`${car} has no brakes${option === null ? '' : ` ${option}`} here`);
  return spec;
}

/** The engine through the gears of a car, both ways. A part-time drive is out, as on any road with grip. */
function overrunFor(car: BodyCarId): Overrun {
  const drive = fourWheelDrive(car) ?? buildCarDrive(car);
  if (!('awd' in drive)) {
    const { axle, map, spinLoss: spin } = drive;
    const front = drive.driven[0] < 2;
    return overrunOf({
      map,
      spin,
      gears: drive.gears.map((g) => ({ name: g.name, ratio: g.ratio * axle.ratio, efficiency: g.efficiency * axle.efficiency })),
      radius: M(drive.radius[drive.driven[0]]!),
      shares: front ? [1, 0] : [0, 1],
    });
  }
  const { map, spinLoss: spin, centre } = drive;
  const primary = primaryAxle(centre);
  const front = primary === 'front' ? 1 : primary === null ? centre.frontShare : 0;
  const axle = drive[primary ?? 'rear'];
  return overrunOf({
    map,
    spin,
    gears: drive.gears.map((g) => ({ name: g.name, ratio: overallRatio(drive, g.name), efficiency: g.efficiency * axle.efficiency })),
    radius: primaryRadius(drive),
    shares: [front, 1 - front],
  });
}

/**
 * The pull of a car whose drive the site has no gears of: its published 0–100 km/h as one constant power, an estimate.
 * The runs only need how long the brakes cool between two stops.
 * @source brakes/stops-start
 */
function pullOfFigure(car: CarBody): (v: Ms) => N {
  const seconds = car.published.zeroTo100S;
  if (seconds === null) throw new Error(`${car.id}: neither a drive nor a published 0–100 km/h`);
  const power = (drivingMassKg(car) * (100 / 3.6) ** 2) / (2 * seconds);
  return (v) => N(power / Math.max(v, 1));
}

const cars = new Map<string, HeatCar>();

/** A car on these tyres and this road; its own tyres by default. It brakes on them as the stops of brake-stops.ts do. */
export const heatCarOf = (id: BodyCarId, tyre?: TyreId, surface: SurfaceId = 'dry'): HeatCar => carOn(id, tyre, surface, false);

/** The same car for hotLaps: with the one μ both ways that the canonical lap has, so that its tyres hold just what the lap asks. */
export const lapCarOf = (id: BodyCarId, tyre?: TyreId): HeatCar => carOn(id, tyre, 'dry', true);

function carOn(id: BodyCarId, tyre: TyreId | undefined, surface: SurfaceId, lap: boolean): HeatCar {
  const car = carBodyById(id);
  if (!car) throw new Error(`no car ${id}`);
  const key = `${id} ${tyre ?? car.tyre.id} ${surface} ${lap}`;
  let made = cars.get(key);
  if (!made) {
    const { front, rear } = tyreRadiiM(car);
    const overrun = carById(id) ? overrunFor(id) : null;
    const grip = gripChassisFor(car, TYRES[tyre ?? car.tyre.id]);
    made = {
      grip: onSurface(lap ? grip : { ...grip, tyres: brakeTyresOf(car, tyre ?? car.tyre.id) }, roadShare(tyre ?? car.tyre.id, surface)),
      radius: [front, rear],
      overrun,
      pull: overrun ? (v) => overrun.pull(v) : pullOfFigure(car),
    };
    cars.set(key, made);
  }
  return made;
}

/** The design of a car's engine: the catalogue's, or the one its id carries (design-engines.ts). */
function engineDesign(id: string): Design | null {
  if (id.startsWith(DESIGN_ENGINE_PREFIX)) return decodeDesign(id.slice(DESIGN_ENGINE_PREFIX.length));
  const spec = engineById(id);
  return spec ? designFromSpec(spec) : null;
}

/** What the site's lap of a car takes. */
function lapPartsOf(id: string) {
  const car = carById(id);
  const design = car && engineDesign(car.engine);
  if (!car || !design) throw new Error(`${id} has no lap: the site drives it round with an engine`);
  return { car, lap: [design, engineFacts(car.engine) ?? design.factory?.published ?? null, vehicleSpec(car)] as const };
}

/** The canonical lap of a car on these tyres, the one every page of the site drives. */
export function heatLapOf(id: string, tyre?: TyreId): LapTrace {
  const { car, lap } = lapPartsOf(id);
  return lapFor(...lap, tyre ?? car.tyre.id);
}

/**
 * That lap planned anew for a car whose brakes give no more than a limit: the track, the engine through its gears, the
 * tyres and the weight transfer are lapFor's, and only the braking is capped. Without a limit it is lapFor's own.
 */
export function replanOf(id: string, tyre?: TyreId): Replan {
  const { car, lap } = lapPartsOf(id);
  const spec = TYRES[tyre ?? car.tyre.id];
  let parts: [ReturnType<typeof lapPowertrain>, ReturnType<typeof gripModel>] | null = null;
  const replan = (limit: BrakeLimit | null): LapTrace => {
    if (!limit) return heatLapOf(id, tyre);
    // Most brakes never need it.
    const [powertrain, grip] = (parts ??= [lapPowertrain(...lap), gripModel(gripChassisFor(car, spec))]);
    return simulateLap(testTrack(), lap[2], spec, powertrain, { grip: withBrakeLimit(grip, limit) });
  };
  return Object.assign(replan, { massKg: lap[2].massKg });
}

const TEN_KMH = 10 / 3.6;

/** The whole tens of km/h that a car reaches with ease. @source brakes/stops-start */
export const easyTop = (id: string): Ms => Ms((Math.floor((carBodyById(id)!.published.vmaxKmh * 0.95) / 10) * 10) / 3.6);

/**
 * From where a car stops when nobody says: 100 km/h, or the most that it reaches with ease. For a row of stops `again`
 * is the car on its road.
 * @source brakes/stops-start
 */
export function stopsFrom(id: string, again: HeatCar | null = null): Ms {
  let from = Ms(Math.min(TEN_STOPS_RUN.from, easyTop(id)));
  // Between two stops it must come to that speed once more, and on ice not every car does.
  while (again && from > 1.5 * TEN_KMH && !reaches(again, from)) from = Ms(Math.round(from / TEN_KMH - 1) * TEN_KMH);
  return from;
}

/** The run of a request, to be advanced. The same request gives the same bits. */
export function heatRunOf(request: HeatRequest): HeatRun {
  const { car: id, option, tyre, surface, run, heat, change, rearLoadKg = 0 } = request;
  const spec = changedBrakes(request.spec ?? brakeSpecOf(id, option), change);
  const loaded = (car: HeatCar): HeatCar => (rearLoadKg > 0 ? withLoad(car, Kg(rearLoadKg)) : car);
  if (run.kind === 'laps') return hotLaps(loaded(lapCarOf(id, tyre)), spec, replanOf(id, tyre), run, heat);
  const car = loaded(heatCarOf(id, tyre, surface));
  return run.kind === 'stops' ? stopsRun(car, spec, { from: stopsFrom(id, run.stops === 1 ? null : car), ...run }, heat) : descentRun(car, spec, run, heat);
}
