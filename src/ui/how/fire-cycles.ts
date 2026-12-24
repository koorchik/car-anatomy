// The cycles behind the fire of the route's first two steps: the cylinder of the car's own engine, a whole drop of fuel and
// smaller ones down to a half, worked out ahead so that the slider «Fuel» only picks one. The whole drop is the very cycle
// «Inside the cylinder» opens with (CylinderRun), which the card leads to.
//
// A smaller drop is the throttle closed a little: less air comes in, and the fuel with it, in the same proportion. The
// spark stays where the whole drop has its best one: a half would like it a degree earlier, which nobody sees.
//
// Pure, so tests/how-fire.test.ts runs it in Node; the page works it in pieces outside the frame.

import { runCycle, type CycleRecord } from '../../combustion/cycle.ts';
import type { Cylinder } from '../../combustion/cylinder.ts';
import { chargeSearch } from '../../engine/cylinder-of.ts';
import type { Engine } from '../../engine/kinematics.ts';
import { CRANKCASE } from '../../scene/cylinder/moment.ts';
import type { Kilograms, Newtons, Pascals } from '../../shared/units.ts';
import { CylinderRun } from '../cylinder/run.ts';
import { DROP } from './live.ts';

/** Drops between the half and the whole one, both counted: the push changes by less than a tenth from one to the next. */
const DROPS = 11;

export class FireCycles {
  readonly cylinder: Cylinder;
  /** What the drops are, shares of the whole one, the least first. */
  readonly shares: readonly number[] = Array.from({ length: DROPS }, (_, i) => DROP.least + ((DROP.most - DROP.least) * i) / (DROPS - 1));
  /** The most the gas of a whole drop ever pushes with: the longest arrow. 0 until it is known. */
  most = 0 as Newtons;
  private readonly run: CylinderRun;
  private readonly records: Array<CycleRecord | null> = this.shares.map(() => null);

  constructor(engine: Engine) {
    this.run = new CylinderRun(engine);
    this.cylinder = this.run.own;
  }

  /** The whole drop first, then the half, then what lies between, each halving the widest gap. Yields between cycles. */
  *work(): Generator<void, void, void> {
    const { run, records, shares, cylinder } = this;
    if (!records.at(-1)) {
      yield* run.prepare();
      const whole = run.shown!.record;
      const radius = cylinder.bore / 2;
      this.most = ((whole.sums.peakPressure - CRANKCASE) * Math.PI * radius * radius) as Newtons;
      records[records.length - 1] = whole;
      yield;
    }
    const whole = records.at(-1)!;
    for (const i of inwards(shares.length)) {
      if (records[i]) continue;
      const share = shares[i]!;
      const point = { ...whole.operating, intakePressure: (whole.operating.intakePressure * share) as Pascals };
      const charged = yield* chargeSearch(cylinder, point, (whole.sums.air * share) as Kilograms);
      records[i] = runCycle(cylinder, charged, null, whole.sums.next);
      yield;
    }
  }

  /** The computed cycle nearest to this drop; null while there is none. */
  pick(drop: number): CycleRecord | null {
    let best: CycleRecord | null = null;
    let off = Infinity;
    for (let i = 0; i < this.records.length; i++) {
      const away = Math.abs(this.shares[i]! - drop);
      if (this.records[i] && away < off) {
        best = this.records[i]!;
        off = away;
      }
    }
    return best;
  }

  /** How much of a whole drop's gas a cycle has in the cylinder. */
  thickness(record: CycleRecord): number {
    return record.sums.charge / this.records.at(-1)!.sums.charge;
  }
}

/** 0 to n − 1 with the ends first and then the middle of every gap, the widest first. */
export function inwards(n: number): number[] {
  const out = [n - 1, 0];
  const gaps: Array<[number, number]> = [[0, n - 1]];
  for (let gap = gaps.shift(); gap; gap = gaps.shift()) {
    const [a, b] = gap;
    if (b - a < 2) continue;
    const middle = (a + b) >> 1;
    out.push(middle);
    gaps.push([a, middle], [middle, b]);
  }
  return out;
}
