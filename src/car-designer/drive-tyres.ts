// The drive of a build on tyres that can warm (tyres plan, stage T5a). Every drive carries what the heat needs, switched
// off, so its figures are those of tyres of one friction until the visitor's switch turns it on in the car under way
// (VehicleCommand 'tyreHeat'): the weather is a command, while other tyres and other cold pressures are another build.

import { Celsius, type BarGauge } from '../shared/units.ts';
import { heatedTyre } from '../tyres/rubber.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import type { BuildTyre, CarBuild } from './build.ts';
import type { DriveBuild } from './drive.ts';
import { carOf } from './own.ts';
import { resolveBuild } from './resolve.ts';
import { axleDims, tyresOf } from './tyres.ts';

/** The weather a drive starts in: that of the laps against the clock. @source vehicle/drive-tyre-weather */
export const DRIVE_WEATHER = { air: Celsius(20), road: Celsius(20) } as const;

/** What a build stands on, said out. */
export const buildTyres = (build: CarBuild): Required<BuildTyre> => tyresOf(carOf(build), build.tyre);

export function withTyreHeat(drive: DriveBuild): DriveBuild {
  const { car, build } = drive.perf;
  const { id, bar } = tyresOf(car, build.tyre);
  const [front, rear] = axleDims(car.tyre);
  return { ...drive, spec: { ...drive.spec, heat: { front: heatedTyre(id, front, bar[0]), rear: heatedTyre(id, rear, bar[1]), ...DRIVE_WEATHER, on: false } } };
}

/** What a visitor puts on the car of the drive; what is left out stays the build's. */
export interface OtherTyres {
  readonly id?: TyreId;
  readonly bar?: readonly [BarGauge, BarGauge];
}

/** The build on those tyres, their sizes its own; another type comes at its usual pressures. */
export function onTyres(build: CarBuild, { id, bar }: OtherTyres): CarBuild {
  if (!id && !bar) return build;
  const { bar: own, ...tyre } = buildTyres(build);
  const other = !!id && id !== tyre.id;
  const pressures = bar ?? (other || !build.tyre?.bar ? undefined : own);
  return resolveBuild({ ...build, tyre: { ...tyre, id: id ?? tyre.id, ...(pressures ? { bar: pressures } : {}) } });
}
