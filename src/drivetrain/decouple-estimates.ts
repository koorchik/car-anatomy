// The rules of a coupling that lets its axle go (control/coupling.ts) for cars whose makers publish none. They stand apart
// from the control so that a car's record, which the pages without a solver load, does not bring the core with it.

import { NewtonMetres, Seconds } from '../shared/units.ts';
import type { DecoupleRule, LetGoRule } from './spec.ts';

/**
 * A rule for a car whose maker names the system but none of its thresholds: all four are estimates of ours. The torque
 * brings a passenger car's propshaft from rest to its speed at 100 km/h in about a tenth of a second, so with a coupling
 * of some 0.05 s lag the axle is back within the 0.2 s that Audi gives for the A6 allroad (docs/research/awd-layouts.md §1.2).
 * What keeps the axle in on a slippery road, for any rule, is the control's own (LET_GO_SHARE in control/coupling.ts).
 * @source drivetrains/decouple-thresholds
 */
export const DECOUPLE_ESTIMATE: Readonly<DecoupleRule> = { throttle: 0.25, slip: 0.03, holdS: Seconds(1), syncNm: NewtonMetres(100) };
/** The same estimates for an axle on whole halfshafts, so that two such cars differ by their axles and not by a guess about their controls. */
export const LET_GO_ESTIMATE: Readonly<LetGoRule> = { throttle: DECOUPLE_ESTIMATE.throttle, slip: DECOUPLE_ESTIMATE.slip, holdS: DECOUPLE_ESTIMATE.holdS };
