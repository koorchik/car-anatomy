// The runs of a design of the brake designer: ten stops, a descent and laps of the heat model, and a stop of the whole
// car, on the donor the design names. The runs themselves are those of src/brakes/runs/; this only puts the design's
// brakes in place of a record's, as brake-heat.ts and brake-stops.ts do for the cars as made. A request is plain data: it
// goes to the worker (brake-design-runs-worker.ts) as it is, and the worker resolves the design's code again.

import { airflowOf, brakesToSpec, sidesOf } from '../brake-designer/to-spec.ts';
import { decodeBrakes } from '../brake-designer/codec.ts';
import { donorOf } from '../brake-designer/donor.ts';
import { descentOf, stopsOf, TRACK_LAPS } from '../brake-designer/evaluate.ts';
import { roadShare } from '../brakes/grip.ts';
import { Hydraulics } from '../brakes/hydraulics.ts';
import type { HeatRecord } from '../brakes/runs/heat-record.ts';
import { hotLaps } from '../brakes/runs/laps.ts';
import type { PortionedRun } from '../brakes/runs/serve.ts';
import type { StopRecord } from '../brakes/runs/stop-record.ts';
import { StopRun } from '../brakes/runs/stop.ts';
import { splitElectronicsOf } from '../brakes/split.ts';
import { carBodyById } from './car-bodies.ts';
import { S } from '../brakes/units.ts';
import { ColdBrakes } from '../brakes/wheel-brakes.ts';
import { catalogueEntry } from '../suspension-designer/catalogue.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { replanOf } from './brake-heat.ts';
import { brakesOf } from './brake-records.ts';
import { brakeChassis } from './brake-stops.ts';
import { carById } from './cars.ts';
import type { BodyCarId } from './ids.ts';

export const HEAT_RUNS = ['stops', 'descent', 'laps'] as const;
export type HeatRunKind = (typeof HEAT_RUNS)[number];
export type DesignRunKind = HeatRunKind | 'stop';

export interface DesignRunRequest {
  /** The design's code (encodeBrakes). */
  code: string;
  run: DesignRunKind;
  /** The donor's own tyres and a dry road by default. */
  tyre?: TyreId;
  surface?: SurfaceId;
}

export type RecordOf<K extends DesignRunKind> = K extends 'stop' ? StopRecord : HeatRecord;

/** How long the car stands after a descent: the fluid is the hottest some minutes after the discs. */
const STAND = S(600);

/** The site drives a car round its canonical lap with the engine it knows. */
export const canLap = (car: BodyCarId): boolean => carById(car) !== undefined;

/** The whole car needs a chassis: the suspension section's own, or the stand-in of a car with a brake record (brakeChassis). */
export const canStop = (car: BodyCarId): boolean => catalogueEntry(car) !== undefined || brakesOf(car) !== undefined;

/** The run of a request, to be advanced; throws for a code nobody can read and for a run its car cannot make. */
export function designRunOf<K extends DesignRunKind>(request: DesignRunRequest & { run: K }): PortionedRun<RecordOf<K>>;
export function designRunOf({ code, run, tyre, surface = 'dry' }: DesignRunRequest): PortionedRun<HeatRecord | StopRecord> {
  const design = decodeBrakes(code);
  if (!design) throw new Error('no design in the code');
  const { car } = design;
  const spec = brakesToSpec(design);
  const donor = donorOf(car, tyre, surface);
  switch (run) {
    case 'stops':
      return stopsOf(design, donor, spec);
    case 'descent':
      return descentOf(design, donor, STAND, spec);
    case 'laps':
      return hotLaps(donorOf(car, tyre).heat, spec, replanOf(car, tyre), { laps: TRACK_LAPS }, { airflow: airflowOf(design) });
    case 'stop': {
      const mu = roadShare(tyre ?? carBodyById(car)!.tyre.id, surface);
      return new StopRun({
        chassis: brakeChassis(car, tyre), hydraulics: new Hydraulics(spec), brakes: new ColdBrakes(spec), surfaceMu: [mu, mu, mu, mu], fromMs: donor.from,
        electronics: (unit) => splitElectronicsOf(spec, unit, sidesOf(design)),
      });
    }
  }
}
