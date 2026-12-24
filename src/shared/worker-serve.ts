// The worker's side of a page's jobs (worker-jobs.ts): the port of its thread, typed by what goes each way, and the
// answer to one request after another. A worker with a protocol of its own (portions, drops) takes the port alone.

import type { JobAnswer, JobRequest } from './worker-jobs.ts';

/** This thread as a worker sees it: `In` is what the page sends, `Out` what it hears. */
export interface WorkerPort<In, Out> {
  onmessage: ((e: MessageEvent<In>) => void) | null;
  /** What is in `transfer` is handed over, not copied. */
  postMessage(message: Out, transfer?: Transferable[]): void;
}

/** The compiler has the page's `self` alone, so its cast to a worker's is here and nowhere else. */
export const workerPort = <In, Out>(): WorkerPort<In, Out> => self as unknown as WorkerPort<In, Out>;

/**
 * Makes this worker answer each request of WorkerJobs with what `job` gives, one at a time; a job that throws answers with
 * its error. `handOver` names what of an answer need not be copied.
 */
export function serveJobs<Q extends object, A>(job: (request: Q) => A, handOver: (data: A) => Transferable[] = () => []): void {
  const port = workerPort<JobRequest<Q>, JobAnswer<A>>();
  port.onmessage = ({ data: request }) => {
    const { id } = request;
    try {
      const data = job(request);
      port.postMessage({ id, data }, handOver(data));
    } catch (error) {
      port.postMessage({ id, error: String(error) });
    }
  };
}
