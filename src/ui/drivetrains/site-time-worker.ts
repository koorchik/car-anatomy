// The worker of site-time.ts: one car's 0–100 at a time, off the page's thread.

import { siteZeroTo100 } from './site-time-job.ts';

interface Request {
  id: number;
  car: string;
}

const scope = self as unknown as { onmessage: ((e: MessageEvent<Request>) => void) | null; postMessage(message: unknown): void };

scope.onmessage = (e) => {
  const { id, car } = e.data;
  try {
    scope.postMessage({ id, data: siteZeroTo100(car) });
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
