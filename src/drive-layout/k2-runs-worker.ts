// The K2 runs' worker (stage V2c1): works out one run after another off the page's thread, as lap-worker.ts does the
// laps, so that four lanes of a race never stall a frame. An answer carries its request's id, and its samples are
// handed over, not copied. src/ui/drivetrains/k2-runner.ts asks and keeps the answers.

import type { K2Request } from '../data/k2-car.ts';
import { anyK2RunOf } from '../data/k2-electric.ts';

interface Request {
  id: number;
  request: K2Request;
}

const scope = self as unknown as { onmessage: ((e: MessageEvent<Request>) => void) | null; postMessage(message: unknown, transfer?: Transferable[]): void };

scope.onmessage = (e) => {
  const { id, request } = e.data;
  try {
    const record = anyK2RunOf(request).finish();
    scope.postMessage({ id, record }, [record.data.buffer as ArrayBuffer]);
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
