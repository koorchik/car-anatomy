// The workers of the pages' calculations (src/shared/worker-jobs.ts, src/ui/drivetrains/k2-runner.ts): one is started
// for the first job, ends once it has had none for a while, and comes back for the next; no job is lost on the way.

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeptJobs, WORKER_IDLE_MS, WorkerJobs } from '../src/shared/worker-jobs.ts';
import { serveJobs, type WorkerPort } from '../src/shared/worker-serve.ts';
import type { K2Request } from '../src/data/k2-car.ts';
import { K2Runner } from '../src/ui/drivetrains/k2-runner.ts';

class FakeWorker {
  static all: FakeWorker[] = [];
  static get alive(): number {
    return FakeWorker.all.filter((w) => !w.ended).length;
  }
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  ended = false;
  readonly asked: Array<{ id: number }> = [];
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(request: { id: number }): void {
    expect(this.ended).toBe(false);
    this.asked.push(request);
  }
  terminate(): void {
    this.ended = true;
  }
  answer(reply: Record<string, unknown>): void {
    this.onmessage!({ data: { id: this.asked.shift()!.id, ...reply } });
  }
}

beforeEach(() => {
  FakeWorker.all = [];
  vi.useFakeTimers();
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('navigator', { hardwareConcurrency: 8 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a worker of jobs', () => {
  const open = () => new Worker('job.js');

  it('starts with the first job, serves the next ones and ends when none has come for a while', async () => {
    const jobs = new WorkerJobs<{ car: string }, number>(open);
    expect(FakeWorker.alive).toBe(0);
    const first = jobs.ask({ car: 'a' });
    const second = jobs.ask({ car: 'b' });
    const [worker] = FakeWorker.all;
    expect(worker!.asked).toMatchObject([{ car: 'a' }, { car: 'b' }]);
    worker!.answer({ data: 1 });
    expect(await first).toBe(1);
    // A long job is not idleness.
    vi.advanceTimersByTime(3 * WORKER_IDLE_MS);
    expect(FakeWorker.alive).toBe(1);
    worker!.answer({ data: 2 });
    expect(await second).toBe(2);
    vi.advanceTimersByTime(WORKER_IDLE_MS / 2);
    const third = jobs.ask({ car: 'c' });
    vi.advanceTimersByTime(WORKER_IDLE_MS);
    worker!.answer({ data: null });
    expect(await third).toBeNull();
    vi.advanceTimersByTime(WORKER_IDLE_MS);
    expect(FakeWorker.alive).toBe(0);

    const later = jobs.ask({ car: 'd' });
    expect(FakeWorker.all).toHaveLength(2);
    FakeWorker.all[1]!.answer({ data: 4 });
    expect(await later).toBe(4);
  });

  it('fails a job that fails, and every one it owes when it cannot load, so the page does them itself', async () => {
    const jobs = new WorkerJobs<{ car: string }, number>(open);
    const bad = jobs.ask({ car: 'a' });
    FakeWorker.all[0]!.answer({ error: 'no such car' });
    await expect(bad).rejects.toThrow('no such car');
    const owed = [jobs.ask({ car: 'b' }), jobs.ask({ car: 'c' })];
    FakeWorker.all[0]!.onerror!();
    for (const job of owed) await expect(job).rejects.toThrow();
    await expect(jobs.ask({ car: 'd' })).rejects.toThrow();
    expect(FakeWorker.all).toHaveLength(1);
    expect(FakeWorker.alive).toBe(0);
  });
});

describe('kept answers', () => {
  it('are asked for once, and the page does what the worker could not', async () => {
    const here = vi.fn((request: { car: string }) => (request.car === 'none' ? Promise.reject(new Error('no such car')) : Promise.resolve(`${request.car} here`)));
    const jobs = new KeptJobs<{ car: string }, string>({ worker: () => new Worker('job.js'), here, key: (r) => r.car, keep: 2 });
    const a = jobs.get({ car: 'a' });
    expect(jobs.get({ car: 'a' })).toBe(a);
    const [worker] = FakeWorker.all;
    worker!.answer({ data: 'a there' });
    expect(await a).toBe('a there');
    const b = jobs.get({ car: 'b' });
    worker!.answer({ error: 'out of memory' });
    expect(await b).toBe('b here');
    // A failed job is not kept: it is tried again.
    for (const times of [2, 3]) {
      const none = jobs.get({ car: 'none' });
      worker!.answer({ error: 'no such car' });
      await expect(none).rejects.toThrow('no such car');
      expect(here).toHaveBeenCalledTimes(times);
    }
    // Two are kept, and the oldest is the first to go.
    void jobs.get({ car: 'c' });
    expect(jobs.get({ car: 'a' })).not.toBe(a);
  });
});

it('the worker answers with the number of the request, and with the error of a job that throws', () => {
  const sent: unknown[] = [];
  const port: WorkerPort<{ id: number; n: number }, unknown> = { onmessage: null, postMessage: (...message) => void sent.push(message) };
  vi.stubGlobal('self', port);
  const buffer = new ArrayBuffer(8);
  serveJobs(
    ({ n }: { n: number }) => {
      if (n < 0) throw new Error('below zero');
      return n * 2;
    },
    () => [buffer],
  );
  const ask = (id: number, n: number): void => port.onmessage!({ data: { id, n } } as MessageEvent<{ id: number; n: number }>);
  ask(7, 21);
  ask(8, -1);
  expect(sent).toEqual([[{ id: 7, data: 42 }, [buffer]], [{ id: 8, error: 'Error: below zero' }]]);
});

it('the runs of the whole car end their workers too, and keep the answers', async () => {
  const runner = new K2Runner();
  const own: K2Request = { car: 'civic-type-r-fk8', lane: 'own', surfaceMu: [1, 1, 1, 1] };
  const runs = [runner.get(own), runner.get({ ...own, surfaceMu: [0.3, 0.3, 0.3, 0.3] })];
  expect(FakeWorker.alive).toBe(2);
  FakeWorker.all[0]!.answer({ data: 'dry' });
  vi.advanceTimersByTime(WORKER_IDLE_MS);
  // The other one still works.
  expect(FakeWorker.alive).toBe(1);
  FakeWorker.all[1]!.answer({ data: 'snow' });
  vi.advanceTimersByTime(WORKER_IDLE_MS);
  expect(FakeWorker.alive).toBe(0);
  expect(await Promise.all(runs)).toEqual(['dry', 'snow']);
  expect(await runner.get(own)).toBe('dry');
  expect(FakeWorker.all).toHaveLength(2);
  void runner.get({ ...own, surfaceMu: [0.5, 0.5, 0.5, 0.5] });
  expect(FakeWorker.alive).toBe(1);
});

it('the pages share a worker for each kind of run, instead of one of their own each', () => {
  for (const file of ['section.ts', 'designer/page.ts', 'designer/run.ts', 'layout/launch-scene.ts', 'layout/steer-scene.ts', 'layout/turn-scene.ts', '../sump/sump-page.ts'])
    expect(readFileSync(new URL(`../src/ui/drivetrains/${file}`, import.meta.url), 'utf8'), file).not.toMatch(/new (K2Runner|SiteTimes|Worker)\b/);
});
