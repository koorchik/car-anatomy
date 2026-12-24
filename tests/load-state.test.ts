// Nothing of a load's state is left out of its snapshot. Every load of the site runs a varied program (scripts/load-program.ts);
// a second one, built alike, drives elsewhere and then takes the first one's snapshot. One step later the two objects are
// compared field by field, whatever a class declares or forgets: a number the step works out anew is the same by then, and
// one that comes from the past and was not handed over is not. Then both go on, and the crank must feel the same to the bit.
//
// A field that may differ stands in ALLOWED with the reason. It sees a state only where the program has made it differ in the
// two, so a new command goes into the program too; what no short drive reaches (a finished lap, a grinding synchroniser) is
// left to the reading of the sources in tests/state.test.ts.

import { describe, expect, it } from 'vitest';
import { CHANGED_AT, loadCases, LoadProgram, type LoadRig } from '../scripts/load-program.ts';

/** Path of a field in a load, with [] for any index, to why it may differ in a copy. */
const ALLOWED: ReadonlyArray<readonly [path: RegExp, reason: string]> = [
  [/^\.sum\./, 'means for the page since the last report: the readings, not the car'],
  [/^\.rattle\./, 'sound: the hits heard since the last report, and the teeth start from the middle of their play'],
  [/\.solver\.lash(Hits|Energy)$/, 'sound: the knocks of the backlash since the voice of the gears last took them'],
  [/\.synchro\.sound\./, 'sound: the last clunk, kept for the voice of the gears'],
  [/^\.knocks\[\]/, 'the knocks of the dogs since the page last took them'],
  [/\.solver\.events\[\]/, 'the events of the solver since they were last taken'],
  [/\.solver\.(S|Sp|Y|Yp|G|dv|mu|rhs|impulse|impact|rowElement|rowMember)$/, 'scratch of the solve: the rows beyond the active ones keep what an earlier step wrote'],
  [/\.solver\.applied$/, 'the torque of an element that slips; of one that holds or is open it is an old one that nothing reads'],
  [/^\.ask\.(held|moded|merged|request)\./, 'the objects a request to the engine is put together in: each is filled before it is read'],
  [/^\.request\./, 'the object a request to the engine is given in: filled before it is read'],
  [/^\.engine\.throttle$/, 'the same for a CVT, which gives it only in the modes that take the throttle'],
  [/\.system\.heat\[\]\.wind/, 'the table of the wind looked up at the last speed: another speed looks it up again'],
  [/\.system\.heat\[\]\.flows\./, 'where the heat of the last thermal step went: for the page'],
  [/\.unit\.controllers\[\]\.(inner\.)?(along|asked|omega|under)$/, 'what the traction control saw at its last tick, written before it is read'],
  [/\.car\.heat\.speed$/, 'the speed of the last thermal step, written before the share of the friction is worked out from it'],
  [/\.car\.sim\.(t|out\.t)$/, 'the clock of the bare chassis: a car on its own tyres reads its own'],
  [/^\.vehicle\.chassis\.(gradeRad|surfaceMu)$/, 'the lift takes the road of every command and has none: its tyres hang in the air'],
];

/** The body of a car that went over its nose stands still (ChassisSim.rolledOver), with what it had worked out before the
 *  last step; the copy works the same out after it. Neither moves the car any more. */
const ROLLED = /^\.vehicle\.chassis\.car\.(sim|chassis)\./;

/** What describes the car and not its state, the same object in both or equal to the letter. */
const DESCRIPTION = new Set(['spec', 'core']);

type Fields = Record<string, unknown>;

/** The paths where two objects built alike differ in a number, a word or a flag, with both values. */
function differences(a: unknown, b: unknown, path = '', out = new Map<string, string>(), seen = new Set<unknown>()): Map<string, string> {
  if (typeof a === 'function' || a === b) return out;
  if (ArrayBuffer.isView(a) && ArrayBuffer.isView(b)) {
    const [x, y] = [a as Float64Array, b as Float64Array];
    const at = x.findIndex((v, i) => !Object.is(v, y[i]));
    if (at >= 0 || x.length !== y.length) out.set(path, `[${at}] ${x[at]} and ${y[at]}`);
  } else if (a && b && typeof a === 'object' && typeof b === 'object') {
    if (seen.has(a)) return out;
    seen.add(a);
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!DESCRIPTION.has(key)) differences((a as Fields)[key], (b as Fields)[key], path + (Array.isArray(a) ? '[]' : `.${key}`), out, seen);
    }
  } else if (!Object.is(a, b)) out.set(path, `${String(a)} and ${String(b)}`);
  return out;
}

const rolledOver = ({ load }: LoadRig): boolean =>
  (load as { vehicle?: { chassis?: { car?: { sim?: { rolledOver?: boolean } } } } }).vehicle?.chassis?.car?.sim?.rolledOver ?? false;

/** Torque of the load on the crank and the crank's speed over the next steps. */
function next(program: LoadProgram, steps: number): number[] {
  const out: number[] = [];
  const { load } = program.rig;
  const step = load.step.bind(load);
  load.step = (input, dt) => {
    const torque = step(input, dt);
    out.push(torque.torqueNm, input.omega);
    return torque;
  };
  program.run(steps * program.dt);
  delete (load as { step?: unknown }).step;
  return out;
}

/**
 * How far the first one has gone when it hands over, s: in the middle of an upshift, of a downshift, and with every setting
 * changed. And how far the other has driven by then; null is a car nobody has driven, which stands as it was built.
 */
const HAND_OVERS = [[3.06, 1.6], [6.98, 2.5], [CHANGED_AT, null]] as const;
/** Steps on after the hand-over: a tenth of a second. */
const ON = 300;

describe('a copy that has driven elsewhere takes the snapshot', () => {
  it.each(loadCases().map((c) => [c.id, c] as const))('%s: every field is handed over', (id, load) => {
    const [one, two] = [new LoadProgram(id, load.make()), new LoadProgram(id, load.make())];
    let copy = two;
    for (const [there, elsewhere] of HAND_OVERS) {
      one.run(there - one.time);
      if (elsewhere === null) copy = new LoadProgram(id, load.make());
      else copy.run(elsewhere);
      copy.rig.sim.restore(one.rig.sim.snapshot());
      copy.rig.sim.pedal = one.rig.sim.pedal;
      copy = new LoadProgram(id, copy.rig).joinAt(one);
      expect(next(copy, 1)).toEqual(next(one, 1));
      const over = rolledOver(one.rig);
      const left = [...differences(one.rig.load, copy.rig.load)].filter(([path]) => !ALLOWED.some(([re]) => re.test(path)) && !(over && ROLLED.test(path)));
      expect(left.map(([path, values]) => `${path}: ${values}`), `at ${there} s`).toEqual([]);
      expect(next(copy, ON)).toEqual(next(one, ON));
    }
  });
});
