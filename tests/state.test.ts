// The state of a simulation declared once (src/shared/state.ts): one method counts, writes and reads. The kinds of values,
// and the one mistake it leaves: two names of a line that differ. tests/load-state.test.ts finds what was left out.

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setState, stateOf, stateSize, type Carried, type State } from '../src/shared/state.ts';

const GEARS = ['R', 'N', '1'] as const;

class Part implements Carried {
  readonly phi = Float64Array.of(1, 2);
  carry(state: State): void {
    state.array(this.phi);
  }
}

class Whole implements Carried {
  time = 3;
  locked = true;
  gear: (typeof GEARS)[number] = '1';
  target: number | null = null;
  readonly codes = Int8Array.of(-1, 5);
  readonly part = new Part();
  double = 6;

  carry(state: State): void {
    this.time = state.num(this.time);
    this.locked = state.flag(this.locked);
    this.gear = state.pick(GEARS, this.gear);
    this.target = state.maybe(this.target, null);
    state.array(this.codes);
    this.part.carry(state);
    if (state.reading) this.double = 2 * this.time;
  }
}

describe('a state declared once', () => {
  it('counts, writes and reads by one method', () => {
    const a = new Whole();
    expect(stateSize(a)).toBe(8);
    const values = stateOf(a);
    expect([...values]).toEqual([3, 1, 2, NaN, -1, 5, 1, 2]);
    // Counting and writing leave the object alone, what follows from it too.
    expect(a).toEqual(new Whole());

    const b = new Whole();
    Object.assign(b, { time: 9, locked: false, gear: 'R', target: 4, double: 18 });
    b.codes.fill(0);
    b.part.phi.fill(0);
    expect(setState(b, values)).toBe(true);
    expect(b).toEqual(a);
  });

  it('carries a number that may be absent both ways', () => {
    const [a, b] = [new Whole(), new Whole()];
    a.target = 0;
    setState(b, stateOf(a));
    expect(b.target).toBe(0);
  });

  it('refuses the numbers of another thing', () => {
    const a = new Whole();
    a.time = 5;
    expect(setState(a, new Float64Array(3))).toBe(false);
    expect(a.time).toBe(5);
  });

  it('refuses a state that changes its size', () => {
    const list = [1];
    const x: Carried = { carry: (state) => list.forEach((v, i) => (list[i] = state.num(v))) };
    stateOf(x);
    list.push(2);
    expect(() => stateOf(x)).toThrow(/size/);
  });
});

describe('the declarations in the sources', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !f.endsWith('shared/state.ts'));
  /** `left = state.kind(right` in each line that exchanges the value of a field. */
  const lines = files.flatMap((f) =>
    [...readFileSync(`src/${f}`, 'utf8').matchAll(/^\s*(?!\s|const )(.*?) = state\.(num|flag|pick|maybe)\((.*)\).*;$/gm)].map(([line, left, kind, args]) => ({
      at: `${f}: ${line!.trim()}`,
      left: left!.split(' ').at(-1)!,
      right: kind === 'pick' ? args!.slice(args!.indexOf(', ') + 2) : kind === 'maybe' ? args!.split(', ')[0]! : args!,
    })),
  );

  it('are found', () => expect(lines.length).toBeGreaterThan(150));

  it('give each field its own value', () => {
    const bare = (name: string) => name.replaceAll('!', '').split(' ?? ')[0]!;
    expect(lines.filter(({ left, right }) => bare(left) !== bare(right)).map((l) => l.at)).toEqual([]);
  });

  it('drop no value: num() and its kin only exchange', () => {
    const lost = files.flatMap((f) => [...readFileSync(`src/${f}`, 'utf8').matchAll(/^\s*state\.(num|flag|pick|maybe)\(.*$/gm)].map(([line]) => `${f}: ${line.trim()}`));
    expect(lost).toEqual([]);
  });
});
