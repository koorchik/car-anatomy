// The car lap's worker: works out a car's lap replay off the page's thread (lap-job.ts), so opening the lap never stalls
// a frame. One request at a time; the answer carries the request's id.

import { carLapData } from './lap-job.ts';
import type { CarId } from '../../data/ids.ts';

interface Request {
  id: number;
  car: CarId;
}

const scope = self as unknown as { onmessage: ((e: MessageEvent<Request>) => void) | null; postMessage(message: unknown): void };

scope.onmessage = (e) => {
  const { id, car } = e.data;
  try {
    scope.postMessage({ id, data: carLapData(car) });
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
