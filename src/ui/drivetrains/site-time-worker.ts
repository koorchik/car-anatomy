// The worker of site-time.ts: one car's 0–100 at a time, off the page's thread.

import { siteZeroTo100 } from './site-time-job.ts';

const scope = self as unknown as { onmessage: ((e: MessageEvent<string>) => void) | null; postMessage(message: unknown): void };

scope.onmessage = (e) => {
  try {
    scope.postMessage({ car: e.data, seconds: siteZeroTo100(e.data) });
  } catch (error) {
    scope.postMessage({ car: e.data, error: String(error) });
  }
};
