// Jobs a page hands to a worker of its own, one worker for each kind of job. The worker starts with the first job and
// ends when it has had none for a while: it holds the whole model it computes with in a memory of its own, and the
// visitor may have left the page for good. The answers live on the page's side, so nothing is lost with it, and the next
// job starts another. The worker answers a request `{ id, … }` with `{ id, data }` or `{ id, error }`: serveJobs() of
// worker-serve.ts is its side.

/** How long a worker without a job stays, ms: a visitor moving a slider or going through the cars starts it once. */
export const WORKER_IDLE_MS = 30_000;

export type JobRequest<Q extends object> = Q & { readonly id: number };
export type JobAnswer<A> = { readonly id: number; readonly data: A } | { readonly id: number; readonly error: string };

interface Waiting<A> {
  resolve: (data: A) => void;
  reject: (error: Error) => void;
}

export class WorkerJobs<Q extends object, A> {
  /** Null before the first job and after the last one's wait. */
  private worker: Worker | null = null;
  /** A worker could not start or load: another would not either. */
  private broken = false;
  private readonly open: () => Worker;
  private readonly waiting = new Map<number, Waiting<A>>();
  private idle: ReturnType<typeof setTimeout> | undefined;
  private next = 1;

  /** `open` makes the worker: `new Worker(new URL(…))` stays with its page, where the bundler finds it. */
  constructor(open: () => Worker) {
    this.open = open;
  }

  /** The worker's answer. Fails when the job fails or no worker can run here: the page then does the job itself. */
  ask(request: Q): Promise<A> {
    const worker = this.start();
    if (!worker) return Promise.reject(new Error('no worker'));
    clearTimeout(this.idle);
    const id = this.next++;
    return new Promise<A>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      worker.postMessage({ ...request, id } satisfies JobRequest<Q>);
    });
  }

  private start(): Worker | null {
    if (this.worker || this.broken) return this.worker;
    try {
      const worker = this.open();
      worker.onmessage = ({ data }: MessageEvent<JobAnswer<A>>) => {
        const wait = this.waiting.get(data.id);
        if (!wait) return;
        this.waiting.delete(data.id);
        if ('error' in data) wait.reject(new Error(data.error));
        else wait.resolve(data.data);
        if (!this.waiting.size) this.idle = setTimeout(() => this.end(), WORKER_IDLE_MS);
      };
      worker.onerror = () => {
        this.broken = true;
        this.end();
        const owed = [...this.waiting.values()];
        this.waiting.clear();
        for (const wait of owed) wait.reject(new Error('the worker failed to load'));
      };
      this.worker = worker;
    } catch {
      this.broken = true;
    }
    return this.worker;
  }

  private end(): void {
    clearTimeout(this.idle);
    this.worker?.terminate();
    this.worker = null;
  }
}

export interface KeptJobsOptions<Q extends object, A> {
  /** Makes the worker, as for WorkerJobs. */
  readonly worker: () => Worker;
  /** The same job on the page's thread, in a chunk of its own after the dictionaries its modules name. */
  readonly here: (request: Q) => Promise<A>;
  /** One name for one request. */
  readonly key: (request: Q) => string;
  /** The answers kept, the oldest going first; all of them when left out. */
  readonly keep?: number;
}

/**
 * Jobs whose answers are kept, so that asking for the same again costs nothing. What the worker cannot do, for it cannot
 * start or the job failed there, the page's thread does.
 */
export class KeptJobs<Q extends object, A> {
  private readonly jobs: WorkerJobs<Q, A>;
  private readonly kept = new Map<string, Promise<A>>();
  private readonly options: KeptJobsOptions<Q, A>;

  constructor(options: KeptJobsOptions<Q, A>) {
    this.options = options;
    this.jobs = new WorkerJobs(options.worker);
  }

  get(request: Q): Promise<A> {
    const { here, key: keyOf, keep = Infinity } = this.options;
    const key = keyOf(request);
    const hit = this.kept.get(key);
    if (hit) return hit;
    const job = this.jobs.ask(request).catch(() => here(request));
    // A failed job is not kept: the next request tries again.
    job.catch(() => {
      if (this.kept.get(key) === job) this.kept.delete(key);
    });
    if (this.kept.size >= keep) this.kept.delete(this.kept.keys().next().value!);
    this.kept.set(key, job);
    return job;
  }
}
