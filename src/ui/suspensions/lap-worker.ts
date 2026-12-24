// The lap scene's worker: works out a car's two laps off the page's thread (lap-job.ts), so a click on another car or
// tyre never stalls a frame. One request at a time; the answer carries the request's id.

import { lapSceneData } from './lap-job.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { CarId } from '../../data/ids.ts';

interface Request {
  id: number;
  car: CarId;
  tyre: TyreId;
}

const scope = self as unknown as { onmessage: ((e: MessageEvent<Request>) => void) | null; postMessage(message: unknown): void };

scope.onmessage = (e) => {
  const { id, car, tyre } = e.data;
  try {
    scope.postMessage({ id, data: lapSceneData(car, tyre) });
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
