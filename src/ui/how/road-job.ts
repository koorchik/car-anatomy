// The work behind steps 7 to 9 of «How a car works»: the route's car evaluated by the car builder, in the portions its
// evaluation yields, and what of it the page needs beside its runs. A worker does it (road-worker.ts), so the step
// before the road loses no frame to it; where no worker can run, the page does it in its idle time (road-runner.ts).
// No DOM: the worker imports it.

import { factoryBuild } from '../../car-designer/build.ts';
import { driveSteps } from '../../car-designer/drive.ts';
import type { Gearbox } from '../../drivetrain/topology.ts';
import type { RoadCar } from '../../vehicle/road-record.ts';
import { HOW_CAR } from './steps.ts';

/** The car of the runs, and its gearbox, whose shafts the picture turns by them (DrivePose). Plain data: a worker sends it whole. */
export interface RouteCar extends RoadCar {
  box: Gearbox;
}

export function* routeCarSteps(): Generator<void, RouteCar, void> {
  const { engine, map, spec, cd } = yield* driveSteps(factoryBuild(HOW_CAR));
  return { engine, map, spec, box: cd.box };
}
