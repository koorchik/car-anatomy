// The worker of site-figures.ts: one figure of a car at a time, off the page's thread.

import type { SiteFigureRequest } from '../../data/site-figures.ts';
import { siteFigure } from './site-figures-job.ts';

const scope = self as unknown as { onmessage: ((e: MessageEvent<{ key: string; request: SiteFigureRequest }>) => void) | null; postMessage(message: unknown): void };

scope.onmessage = ({ data: { key, request } }) => {
  try {
    scope.postMessage({ key, value: siteFigure(request) });
  } catch (error) {
    scope.postMessage({ key, error: String(error) });
  }
};
