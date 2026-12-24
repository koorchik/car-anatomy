// Every car of the site through one fixed program on the crank (load-program.ts), hashed: the torque the load takes from
// the crank on every step, the crank's speed, and what the load reports and shows (speed, gear, clutch, wheels) as often as
// the audio thread reports. A refactoring that changes no number prints the same hashes before and after.
// node scripts/load-hash.ts [part of an id]             the hashes; the last line is of them all
// node --expose-gc --max-semi-space-size=256 scripts/load-hash.ts --cost [part]   time and garbage of the steps and the reports instead

import { createHash, type Hash } from 'node:crypto';
import { loadCases, LoadProgram, type LoadCase } from './load-program.ts';

/** Steps between the audio thread's reports: 512 samples of 16. */
const REPORT_STEPS = 32;
const SECONDS = 15;

/** Every number, flag and word of a plain object, in the order of the names, so that a moved field changes nothing. */
function add(hash: Hash, x: unknown): void {
  if (typeof x === 'number') hash.update(Float64Array.of(x));
  else if (ArrayBuffer.isView(x)) hash.update(x as Uint8Array);
  else if (x && typeof x === 'object') for (const key of Object.keys(x).sort()) add(hash, (x as Record<string, unknown>)[key]);
  else hash.update(String(x));
}

function hashOf(c: LoadCase): string {
  const rig = c.make();
  const { sim, load } = rig;
  const hash = createHash('sha256');
  const torques = new Float64Array(REPORT_STEPS * 2);
  let k = 0;
  const step = load.step.bind(load);
  load.step = (input, dt) => {
    const t = step(input, dt);
    torques[k] = t.torqueNm;
    return t;
  };
  let i = 0;
  new LoadProgram(c.id, rig).run(SECONDS, () => {
    torques[k + 1] = sim.rpm;
    k = (k + 2) % torques.length;
    if (++i % REPORT_STEPS) return;
    hash.update(torques);
    add(hash, load.readings());
    add(hash, load.frame?.());
  });
  return hash.digest('hex').slice(0, 16);
}

/** The least of several goes: the machine's other work only ever adds. */
function costOf(c: LoadCase): string {
  const gc = (globalThis as { gc?: () => void }).gc;
  if (!gc) throw new Error('--cost needs node --expose-gc');
  const rig = c.make();
  const program = new LoadProgram(c.id, rig);
  program.run(6);
  const { load, sim } = rig;
  const report = (): void => {
    // As worklet.ts posts them.
    sim.snapshot();
    load.readings();
    load.frame?.();
  };
  const best = (n: number, go: () => void): [us: number, bytes: number] => {
    let [us, bytes] = [Infinity, Infinity];
    for (let r = 0; r < 12; r++) {
      gc();
      const [heap, t] = [process.memoryUsage(), process.hrtime.bigint()];
      go();
      const took = Number(process.hrtime.bigint() - t) / 1e3;
      const now = process.memoryUsage();
      us = Math.min(us, took / n);
      bytes = Math.min(bytes, (now.heapUsed - heap.heapUsed + now.arrayBuffers - heap.arrayBuffers) / n);
    }
    return [us, bytes];
  };
  const step = best(1500, () => program.run(1500 * program.dt));
  const reports = best(400, () => { for (let i = 0; i < 400; i++) report(); });
  const show = ([us, b]: [number, number]): string => `${us.toFixed(2).padStart(7)} µs ${b.toFixed(0).padStart(6)} B`;
  return `step ${show(step)}   report ${show(reports)}`;
}

const args = process.argv.slice(2);
const cost = args.includes('--cost');
const part = args.find((a) => !a.startsWith('--')) ?? '';
const all = createHash('sha256');
for (const c of loadCases().filter(({ id }) => id.includes(part))) {
  const line = cost ? costOf(c) : hashOf(c);
  all.update(line);
  console.log(c.id.padEnd(40), line);
}
if (!cost) console.log('all'.padEnd(40), all.digest('hex').slice(0, 16));
