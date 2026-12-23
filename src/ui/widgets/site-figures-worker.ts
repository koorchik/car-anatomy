// The worker of site-figures.ts: one figure of a car at a time, off the page's thread.

import type { SiteFigureRequest } from '../../data/site-figures.ts';
import { siteFigure } from './site-figures-job.ts';

const scope = self as unknown as { onmessage: ((e: MessageEvent<{ id: number; request: SiteFigureRequest }>) => void) | null; postMessage(message: unknown): void };

scope.onmessage = ({ data: { id, request } }) => {
  try {
    scope.postMessage({ id, data: siteFigure(request) });
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
