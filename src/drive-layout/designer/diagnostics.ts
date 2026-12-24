// What a design's figures say about it (stage V9a): findings with their numbers, by code. Nothing here forbids a
// design; a fatal finding means the car as set does not do its job at all, and no driveline of the section's cars has
// one (tests/drivetrain-designer.test.ts). The page has the words. No DOM, no text.

import { TIGHT_TURN_RUN, CIRCLE_RUN } from '../k2-runs.ts';
import type { AxleName } from '../../drivetrain/awd-car.ts';
import { drives, hangsOnCoupling, hasCentreGears, hasDog, onAxle, twinClutchAxle } from './design.ts';
import type { DrivelinePerformance } from './evaluate.ts';

export type Severity = 'fatal' | 'warning' | 'note';

export type FindingCode =
  /** The driver's dog or a permanently shut clutch ties the axles on asphalt; `nm` at the wheels, `lock` 1 where the dog is a centre differential's lock. */
  | 'windup-dog' | 'windup-clutch'
  /** An axle device that multiplies a wheel's torque has nothing to multiply once the wheel hangs in the air. */
  | 'lifted-wheel'
  /** The same between the axles. */
  | 'lifted-axle'
  /** An axle without a differential scrubs its tyres in every turn. */
  | 'spool'
  /** Two clutches without overspeed never push the outer wheel ahead while the other axle's wheels roll; with too little of it they
   *  brake it in turns between two radii. `gasFrom` and `gasTo`: the radii left at full gas on the 40 m circle, both 0 for none. */
  | 'vectoring-no-overspeed' | 'vectoring-radius'
  /** The clutches cannot carry the second axle's part of the start. */
  | 'clutch-short'
  /** A coupling geared like the other axle locks once it holds, and then the tyres set the split and not its capacity. */
  | 'coupling-no-lead'
  /** Clutches whose lead keeps them slipping on the motorway make more heat than they shed; W. */
  | 'coupling-heat'
  /** Clutches that hold there leave the lead to the tyres, which push the axles against each other; W. */
  | 'lead-scrub'
  /** The gears' split stands so far from the share at which both axles reach their limit together that the launch loses by it. */
  | 'split-far'
  /** One driven wheel on ice stops the car on the level, or below a mild ramp. */
  | 'ice-stuck' | 'ice-weak'
  /** The engine in its lowest gear cannot move the car up a ramp. */
  | 'no-pull';

export interface Finding {
  code: FindingCode;
  severity: Severity;
  /** The axle it is about, where one is. */
  axle?: AxleName;
  values: Readonly<Record<string, number>>;
}

/** A launch longer by this share because of the split is worth a word, and by this one a warning [our choices]. @source drivetrains/designer-verdicts */
const SPLIT_NOTE = 0.05;
/** @source drivetrains/designer-verdicts */
const SPLIT_WARNING = 0.2;
/** Capacity short of the demand at the start by this much is worth a word. @source drivetrains/designer-verdicts */
const SHORT = 0.9;
/** A preload under this leaves a lifted wheel's axle without drive, N·m [our choice: a twentieth of what moves a car]. @source drivetrains/designer-verdicts */
const PRELOAD_HELPS = 40;
/** A lead smaller than this is taken up by the tyres' own slip [our choice: a road tyre slips 0.5 % under light drive]. @source drivetrains/designer-verdicts */
const LEAD = 0.004;
/** Heat clutches between the axles shed for hours, W [our choice: at the leads makers publish they make half of it at the most]. @source drivetrains/designer-verdicts */
const HEAT_W = 500;
/** Share of the cruise's power that the tyres may lose to the lead before it is worth a warning [our choice: a car as made loses under 1 %]. @source drivetrains/designer-verdicts */
const SCRUB = 0.03;
/** Clutches that hold less than this share of what tied axles would are not felt in a tight turn [our choice: VW counts parking under a
 *  low contact pressure as "no strain on clutch"]. @source drivetrains/designer-verdicts */
const CLUTCH_WINDS = 0.25;
/** Grades a car with one wheel on ice should climb, tan θ: a level road, a garage ramp's lip [our choices]. */
const ICE_LEVEL = 0;
/** @source drivetrains/designer-verdicts */
const ICE_MILD = 0.04;
/** The start on a hill every car is expected to make, as force over weight [the gearbox designer's 15 %]. @source drivetrains/designer-verdicts */
const PULL_G = 0.15;

/** @source drivetrains/designer-verdicts */
export function diagnoseDriveline(p: DrivelinePerformance): Finding[] {
  const { design: d, car } = p;
  const out: Finding[] = [];
  const add = (code: FindingCode, severity: Severity, values: Record<string, number>, axle?: AxleName): void => {
    out.push({ code, severity, values, ...(axle ? { axle } : {}) });
  };
  const axles = (['front', 'rear'] as const).filter((a) => drives(d, a));

  if (p.pullG < PULL_G) add('no-pull', p.pullG <= car.roadLoad.a / (car.massKg * 9.81) ? 'fatal' : 'warning', { pull: p.pullG });

  // The tight turn: a dog the driver may open is a warning about its use; one shut from the start, about the car.
  if (p.windup.by === 'dog') {
    add('windup-dog', hasDog(d) && d.dogEngaged ? 'warning' : 'note', { lock: d.cls === 'permanent' ? 1 : 0, nm: p.windup.wheelNm, gap: p.windup.speedGap, radius: TIGHT_TURN_RUN.radiusM });
  } else if (p.windup.by === 'clutch' && p.windup.ofTied >= CLUTCH_WINDS) add('windup-clutch', 'note', { nm: p.windup.wheelNm, gap: p.windup.speedGap, radius: TIGHT_TURN_RUN.radiusM });

  // A wheel off the road carries nothing, and TBR times nothing is nothing.
  for (const axle of axles) {
    const device = onAxle(d, 'device', axle);
    if (device === 'locked') add('spool', 'warning', {}, axle);
    const biased = device === 'torsen' || device === 'helical' || device === 'plate';
    if (biased && !d.edl && onAxle(d, 'preload', axle) < PRELOAD_HELPS) add('lifted-wheel', 'note', { preload: onAxle(d, 'preload', axle) }, axle);
  }
  if (hasCentreGears(d) && d.centreDevice === 'self-locking' && !d.centreLock && d.centreClutchNm === 0 && d.centrePreload < PRELOAD_HELPS && !d.edl) add('lifted-axle', 'note', { preload: d.centrePreload });

  const twin = twinClutchAxle(d);
  if (twin && p.vectoring?.dead) {
    const { from, to } = p.vectoring.dead;
    const { from: gasFrom, to: gasTo } = p.vectoring.deadAtGas ?? { from: 0, to: 0 };
    if (d.overspeed < LEAD) add('vectoring-no-overspeed', 'warning', { overspeed: d.overspeed, gasFrom, gasTo }, twin);
    else add('vectoring-radius', from < CIRCLE_RUN.radiusM && to > CIRCLE_RUN.radiusM ? 'warning' : 'note', { from, to, overspeed: d.overspeed, gasFrom, gasTo }, twin);
  } else if (p.vectoring?.kind === 'superposition' && p.vectoring.dead && p.vectoring.dead.to > TIGHT_TURN_RUN.radiusM) {
    add('vectoring-radius', p.vectoring.dead.to > CIRCLE_RUN.radiusM ? 'warning' : 'note', { from: 0, to: p.vectoring.dead.to, overspeed: onAxle(d, 'stage', p.vectoring.axle) }, p.vectoring.axle);
  }

  if (p.clutch && p.clutch.capacityNm < SHORT * p.clutch.needNm) {
    add('clutch-short', p.clutch.capacityNm < p.clutch.needNm / 2 ? 'warning' : 'note', { need: p.clutch.needNm, capacity: p.clutch.capacityNm, share: p.clutch.share, ideal: p.clutch.idealShare }, p.clutch.axle);
  }
  if (hangsOnCoupling(d) && d.couplingMode !== 'viscous' && p.clutch && p.clutch.lead < LEAD) add('coupling-no-lead', 'note', { lead: p.clutch.lead }, p.clutch.axle);
  if (p.clutch && p.clutch.heatW > HEAT_W) add('coupling-heat', 'warning', { watts: p.clutch.heatW, lead: p.clutch.lead }, p.clutch.axle);
  if (p.clutch && p.clutch.cruiseLoss > SCRUB && p.clutch.tyreW > p.clutch.heatW) add('lead-scrub', 'warning', { watts: p.clutch.tyreW, lead: p.clutch.lead, share: p.clutch.cruiseLoss }, p.clutch.axle);

  // Free gears hold the tyres to their share. A self-locking centre, a viscous unit or a clutch beside the gears lets it
  // move, each by its own law, and an engine too weak for the tyres never asks: so the launch itself is the judge.
  if (p.splitCost > SPLIT_NOTE) add('split-far', p.splitCost > SPLIT_WARNING ? 'warning' : 'note', { split: d.centreSplit, ideal: p.idealSplit.dry, snow: p.idealSplit.snow, cost: p.splitCost });

  if (p.ice.grade <= ICE_LEVEL) add('ice-stuck', d.driven === 'both' ? 'warning' : 'note', { grade: p.ice.grade }, p.ice.axle);
  else if (p.ice.grade < ICE_MILD) add('ice-weak', 'note', { grade: p.ice.grade }, p.ice.axle);

  const order: Severity[] = ['fatal', 'warning', 'note'];
  return out.sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));
}

/** The worst of the findings, for the verdict; null: nothing to say. */
export const worstOf = (findings: readonly Finding[]): Severity | null => findings[0]?.severity ?? null;
