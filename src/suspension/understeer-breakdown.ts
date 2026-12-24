// The understeer breakdown (suspensions plan, the handling scene, step 3; stage P12b): how much of a car's understeer
// gradient each term gives, found by turning the terms off in the free car and driving the skidpad's linear range again.
//
// The terms go in the order of Vilela & Barbosa (GM do Brasil, JBSMSE 2011, Table 3), who add them one at a time to a
// bicycle model and read the gradient after each: the tyres with the load transfer first, then the tyres' aligning
// moments, the compliance of the suspension and steering, and the steer the wheels take with travel. Their table has no
// camber term; ours puts the camber on roll beside the roll steer, with the geometry. Each share is the gradient with
// the term on less the gradient without it, every term before it on and every term after it off, so the shares add up
// to the whole gradient exactly; a share depends a little on the order, since the terms work on each other (a wheel
// that steers out of the turn takes less side force for the compliance to work on).
//
// The runs are the skidpad's, stopped once past the linear range (untilG), computed in portions (advance) as the scene
// asks. No DOM.

import type { Gravities, Milliseconds, Seconds } from '../shared/units.ts';
import type { Chassis } from './chassis.ts';
import type { DriverParams } from './driver.ts';
import { COMPLIANCE_ILLUSTRATIVE, type Compliance, type FreeCarOptions, type FreeCarTerms } from './free-car.ts';
import { LINEAR_RANGE_G, SkidpadRun } from './skidpad.ts';

export type UndersteerTerm = 'tyres' | 'aligning' | 'compliance' | 'camber' | 'rollSteer';

/** The terms in the order they are added (see the header). */
export const UNDERSTEER_TERMS: readonly UndersteerTerm[] = ['tyres', 'aligning', 'compliance', 'camber', 'rollSteer'];

/** GM do Brasil's vehicle 1 (Vilela & Barbosa 2011, Table 3), °/g after each term is added: the bicycle model with the
 *  tyres alone, then the aligning moment, the lateral load transfer, the suspension and steering compliances and the
 *  steer with suspension travel; measured 3.85°/g. @source suspension/understeer-budget */
export const GM_DO_BRASIL_1 = Object.freeze({ tyres: 0.53, aligning: 0.66, transfer: 0.76, compliance: 2.71, kinematic: 3.92, measured: 3.85 });

/** Vehicle 1's shares of its 3.92°/g in our terms: the tyres with the load transfer, the aligning moment, the compliance
 *  and the kinematic steer (no camber term there). */
export const GM_DO_BRASIL_1_SHARES: Readonly<Record<'tyres' | 'aligning' | 'compliance' | 'kinematic', number>> = Object.freeze({
  tyres: (GM_DO_BRASIL_1.tyres + GM_DO_BRASIL_1.transfer - GM_DO_BRASIL_1.aligning) / GM_DO_BRASIL_1.kinematic,
  aligning: (GM_DO_BRASIL_1.aligning - GM_DO_BRASIL_1.tyres) / GM_DO_BRASIL_1.kinematic,
  compliance: (GM_DO_BRASIL_1.compliance - GM_DO_BRASIL_1.transfer) / GM_DO_BRASIL_1.kinematic,
  kinematic: (GM_DO_BRASIL_1.kinematic - GM_DO_BRASIL_1.compliance) / GM_DO_BRASIL_1.kinematic,
});

/** The run that has the terms up to and including `upTo` on. */
function stepOptions(upTo: number, base: FreeCarOptions, compliance: Compliance | null): FreeCarOptions {
  const on = (term: UndersteerTerm): boolean => UNDERSTEER_TERMS.indexOf(term) <= upTo;
  const terms: Partial<FreeCarTerms> = { aligning: on('aligning'), camberOnRoll: on('camber'), rollSteer: on('rollSteer') };
  return { ...base, terms, compliance: on('compliance') ? compliance : null };
}

/** Where the runs stop: a little past the linear range, so its fit is whole. @source suspension/numerics */
const UNTIL_G = LINEAR_RANGE_G[1] + 0.05;

export interface UndersteerBreakdownResult {
  /** The whole gradient, rad per g (all terms on), and each term's share of it, rad per g; the shares add up to it. */
  total: number;
  shares: Record<UndersteerTerm, number>;
}

/** @source suspension/understeer-budget */
export class UndersteerBreakdown {
  readonly chassis: Chassis;
  /** The gradient after each term is added, rad per g (UNDERSTEER_TERMS order); NaN until its run is done. */
  readonly steps: Float64Array;
  private readonly runs: SkidpadRun[];
  /** The order the runs go in: the whole car first, so the scene shows its total before the parts. */
  private readonly order: number[];
  private next = 0;

  constructor(chassis: Chassis, options: { car?: FreeCarOptions; driver?: DriverParams; dt?: Seconds } = {}) {
    this.chassis = chassis;
    const base = options.car ?? {};
    const compliance = base.compliance === undefined ? COMPLIANCE_ILLUSTRATIVE : base.compliance;
    this.steps = new Float64Array(UNDERSTEER_TERMS.length).fill(Number.NaN);
    const order = (this.order = UNDERSTEER_TERMS.map((_, k) => UNDERSTEER_TERMS.length - 1 - k));
    this.runs = [];
    for (const k of order) {
      this.runs[k] = new SkidpadRun(chassis, { car: stepOptions(k, base, compliance), untilG: UNTIL_G as Gravities, driver: options.driver, dt: options.dt });
    }
  }

  get done(): boolean {
    return this.next >= this.order.length;
  }

  /** Runs on for up to `budgetMs` of wall time; returns whether every run is done. */
  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    while (!this.done) {
      const k = this.order[this.next]!;
      const run = this.runs[k]!;
      run.advance(Math.max(0.5, until - performance.now()) as Milliseconds);
      if (run.done) {
        this.steps[k] = run.result().gradient;
        this.next++;
      }
      if (performance.now() >= until) break;
    }
    return this.done;
  }

  /** Runs every step to the end. */
  finish(): UndersteerBreakdownResult {
    while (!this.advance(1000));
    return this.result()!;
  }

  /** The whole gradient once its run is done (NaN before). */
  get total(): number {
    return this.steps[UNDERSTEER_TERMS.length - 1]!;
  }

  /** The shares, once every run is done; null before. */
  result(): UndersteerBreakdownResult | null {
    if (!this.done) return null;
    const shares = {} as Record<UndersteerTerm, number>;
    UNDERSTEER_TERMS.forEach((term, k) => (shares[term] = this.steps[k]! - (k > 0 ? this.steps[k - 1]! : 0)));
    return { total: this.total, shares };
  }
}
