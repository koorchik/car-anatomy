// The state of a simulation declared once (src/shared/state.ts): one method counts, writes and reads. The kinds of values,
// and by the sources the two mistakes it leaves: two names of a line that differ, and a field no line has. The second is
// also what tests/load-state.test.ts looks for by driving, in whole loads, but only where its program reaches the field.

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
      at: `${f}: ${line.trim()}`,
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

  /** A field that changes and is not carried, by class, with the reason. */
  const NOT_CARRIED: Record<string, Record<string, string>> = {
    'figures of the last step for a page or a record, which no step reads': {
      RegenBlend: 'motorN frictionN heldN batteryW acceptW limit',
      LaunchDriver: 'onLimit',
      FreeCar: 'accel',
      BrakeControl: 'yawNm',
      VectoringControl: 'yawNm',
      CouplingControl: 'aim',
      CvtControl: 'capacityNm targetOmega',
      ThsControl: 'mg1Nm mg2Nm mg1Omega mg2Omega batteryW outputNm engineTargetOmega mode',
      MotorControl: 'shareTarget',
      GearedLoad: 'sum',
    },
    'worked out in a step before it is read there': {
      TractionControl: 'along bend oneSide',
      DriverAids: 'asleep',
      DrivetrainSolver: 'dragApplied rows',
      LaunchDriver: 'centreFree',
    },
    'follows from what is carried': {
      BrakeSystem: 'boils',
      HeatedBrake: 'windOmega windMix windVanes windInner windOuter',
      StabilityControl: 'bands',
      LapDriver: 'planned plannedGive plannedTyres planLapS',
      LaunchDriver: 'how swapTime',
      CouplingControl: 'mode',
      DctDrive: 'mode',
      ManualControl: 'idleRaiseRpm',
    },
    'carried by the chassis around it (RoadChassis)': { FreeCar: 'steer ax ay yawAcc' },
    'set by whoever builds the car, and never across threads': {
      FreeCar: 'ground',
      AutomaticControl: 'tuning',
      CouplingControl: 'hold',
      MotorControl: 'regenFadeMs holdsSlip',
      TyreHeat: 'account',
    },
    'the lift has no road': { LiftChassis: 'gradeRad' },
  };

  it('leave out no field that changes, but for those with a reason', () => {
    const left: string[] = [];
    let classes = 0;
    for (const f of files) {
      for (const [source, name] of readFileSync(`src/${f}`, 'utf8').matchAll(/^(?:export )?(?:abstract )?class (\w+)[\s\S]*?^}/gm)) {
        const carry = /^  (?:override )?carry\(state: State\): void \{\n([\s\S]*?)^  \}/m.exec(source)?.[1];
        if (!carry) continue;
        classes++;
        // A field that is not readonly: its declaration stands at the class's own indent.
        for (const [, words, field] of source.matchAll(/^  ((?:(?:private|protected|public|readonly) )*)(\w+)\??(?:: | = |;)/gm)) {
          if (!words!.includes('readonly') && !new RegExp(`\\b${field}\\b`).test(carry)) left.push(`${name}.${field}`);
        }
      }
    }
    expect(classes).toBeGreaterThan(35);
    const known = Object.values(NOT_CARRIED).flatMap((byClass) => Object.entries(byClass).flatMap(([name, fields]) => fields.split(' ').map((field) => `${name}.${field}`)));
    expect(left.sort()).toEqual(known.sort());
  });
});
