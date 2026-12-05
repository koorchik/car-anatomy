// The springs scene (suspensions plan, scenes, the springs (`springs`), stage P14): the page's corner on a stand with a load on it,
// 0–600 kg on top of the body's share, and five kinds of spring in its place. A steel coil, a torsion bar and a leaf
// follow one linear law (each at its own motion ratio, which the corner's wheel rate already holds), so they share a
// curve: the body sinks and its frequency falls as the load grows. A levelled air spring keeps its height and its
// rate follows the load, so the frequency stays nearly where it was; a levelled hydropneumatic strut keeps its height
// by adding oil, its gas shrinks and the frequency rises (spring-types.ts, docs/research/suspensions.md 1.3). Without
// levelling a gas spring sinks like a coil but stiffens as it goes.
//
// The spring is built for the corner's own static load at its own rate along the element: every kind starts at the
// corner's frequency with nothing on it. The frequency is the body's on the wheel rate in series with the tyre; the
// wheel rate scales with the spring's rate along its axis (the motion ratio does not change with the load, the stand
// holds the wheel at its travel). Pure: no DOM, no text.

import { bumpStopForce, coilForce, G, gasSpringFor, gasSpringForce, P_ATM_PA } from './forces.ts';
import type { ResolvedCorner } from './setup.ts';
import { springUnderLoad, type SpringAtDesign, type SpringType } from './spring-types.ts';

export type ElementId = 'coil' | 'torsion' | 'leaf' | 'air' | 'hydro';
export const ELEMENTS: readonly ElementId[] = ['coil', 'torsion', 'leaf', 'air', 'hydro'];

/** The law an element follows: torsion bars and leaves are linear springs like a coil. */
export const lawOf = (id: ElementId): SpringType => (id === 'air' || id === 'hydro' ? id : 'coil');

/** Load on the corner over the body's own share, kg: the plan's 0–600 kg. */
export const LOAD_KG: readonly [number, number] = [0, 600];
/** Length the gas spring is built at, m: the force law depends only on how far it moves from there. */
const DESIGN_LEN_M = 0.3;

/** What the stand needs of the corner. */
export interface StandSpring {
  /** The body's share at rest, kg, and the spring's force and rate along its axis there, N and N/m. */
  sprungKg: number;
  staticN: number;
  rateNm: number;
  /** Spring motion ratio at rest (spring travel per wheel travel) and the wheel rate, N/m. */
  mr: number;
  wheelRate: number;
  kt: number;
  /** Wheel travel from rest to the bump stop, m. */
  toStopM: number;
}

export function standSpring(rc: ResolvedCorner): StandSpring {
  const mr = Math.abs(rc.atRest.mrSpring) || 1;
  return {
    sprungKg: rc.sprungKg,
    staticN: rc.spring.staticN,
    rateNm: rc.spring.rate,
    mr,
    wheelRate: rc.wheelRate,
    kt: rc.tyre.kt,
    toStopM: rc.bumpStop.travelM,
  };
}

/** The corner with `loadKg` on it. */
export interface LoadState {
  loadKg: number;
  /** Body frequency on the wheel rate in series with the tyre, Hz. */
  hz: number;
  wheelRate: number;
  /** How far the body sank at the wheel, m (0 when levelled). */
  sagM: number;
  /** Whether the sag reaches the bump stop. */
  onStop: boolean;
  /** Gas springs: gauge pressure, Pa, and the gas volume as a share of the empty corner's (NaN for a steel spring). */
  gaugePa: number;
  gasShare: number;
  /** Hydropneumatic: oil pumped in by the levelling, as a share of the empty corner's gas volume (0 otherwise). */
  oilShare: number;
}

export function loadState(s: StandSpring, id: ElementId, levelled: boolean, loadKg: number): LoadState {
  const type = lawOf(id);
  const extraAlongN = (loadKg * G) / s.mr;
  const design: SpringAtDesign = { type, staticN: s.staticN, rateNm: s.rateNm, lenM: DESIGN_LEN_M, levelled: levelled && type !== 'coil' };
  const under = springUnderLoad(design, s.staticN + extraAlongN);
  const wheelRate = s.wheelRate * (under.rateNm / s.rateNm);
  const ride = (wheelRate * s.kt) / (wheelRate + s.kt);
  const hz = Math.sqrt(ride / (s.sprungKg + loadKg)) / (2 * Math.PI);
  // The spring's sag reaches the wheel so that a steel spring sinks by load over the wheel rate: the wheel rate holds the
  // preload term of a motion ratio that changes with travel, which rate·mr² leaves out.
  const sagM = (under.sagM * s.mr * s.rateNm) / s.wheelRate;
  let gaugePa = Number.NaN;
  let gasShare = Number.NaN;
  let oilShare = 0;
  if (type !== 'coil') {
    const g = gasSpringFor(type, s.staticN, s.rateNm, DESIGN_LEN_M);
    const loadN = s.staticN + extraAlongN;
    gaugePa = loadN / g.areaM2;
    const pAbs = gaugePa + P_ATM_PA;
    if (design.levelled) {
      // Air is pumped into the bellows (its volume stays), oil into the strut (the nitrogen keeps its mass).
      gasShare = type === 'air' ? 1 : (g.pressurePa / pAbs) ** (1 / g.n);
      oilShare = type === 'air' ? 0 : 1 - gasShare;
    } else {
      gasShare = (g.pressurePa / pAbs) ** (1 / g.n);
    }
  }
  return { loadKg, hz, wheelRate, sagM, onStop: sagM >= s.toStopM, gaugePa, gasShare, oilShare };
}

/** One curve of the chart «frequency from load»: `count` loads over LOAD_KG. */
export interface LoadCurve {
  kg: Float64Array;
  hz: Float64Array;
  /** The first load at which the body sits on the bump stop, kg (Infinity: never in the range). */
  stopKg: number;
}

export function loadCurve(s: StandSpring, id: ElementId, levelled: boolean, count = 61): LoadCurve {
  const kg = new Float64Array(count);
  const hz = new Float64Array(count);
  let stopKg = Infinity;
  for (let i = 0; i < count; i++) {
    const m = LOAD_KG[0] + ((LOAD_KG[1] - LOAD_KG[0]) * i) / (count - 1);
    const st = loadState(s, id, levelled, m);
    kg[i] = m;
    hz[i] = st.hz;
    if (st.onStop && stopKg === Infinity) stopKg = m;
  }
  return { kg, hz, stopKg };
}

/** The three behaviours the chart shows, each with its levelling: steel (all linear kinds), air and hydropneumatic. */
export const CHART_LAWS: readonly { id: ElementId; law: SpringType }[] = [
  { id: 'coil', law: 'coil' },
  { id: 'air', law: 'air' },
  { id: 'hydro', law: 'hydro' },
];

/** Where the stand holds the corner with a load on it: the wheel's travel, the forces along the spring and the stop. */
export interface StandPose {
  travel: number;
  springN: number;
  stopN: number;
  /** Whether the bump stop carries part of the load. */
  onStop: boolean;
}

/**
 * The corner's equilibrium with `loadKg` on it, on its real tables: the spring through its varying motion ratio and
 * the bump stop, which takes over when a steel spring (or an unlevelled gas spring) sinks onto it. A levelled spring
 * stays at the corner's ride height with the force the load asks for.
 */
export function standPose(rc: ResolvedCorner, id: ElementId, levelled: boolean, loadKg: number): StandPose {
  const axle = rc.axle;
  const type = lawOf(id);
  const q0 = rc.staticTravelM;
  const len0 = axle.value('springLen', q0);
  const gas = type === 'coil' ? null : gasSpringFor(type, rc.spring.staticN, rc.spring.rate, len0);
  const sp = rc.spring;
  const bs = rc.bumpStop;
  const forces = (q: number): { springN: number; stopN: number; support: number } => {
    const len = axle.value('springLen', q);
    const springN = gas ? gasSpringForce(gas, len) : coilForce(sp.rate, sp.freeM, len, sp.rate2, sp.fromM);
    const dl = axle.value('damperLen', q);
    const stopN = dl < bs.contactM ? bumpStopForce(bs.contactM - dl, bs.rate, bs.lengthM) : 0;
    return { springN, stopN, support: springN * axle.value('mrSpring', q) + stopN * axle.value('mrDamper', q) };
  };
  const rest = forces(q0);
  const target = rest.support + loadKg * G;
  if (levelled && gas) {
    const mr = axle.value('mrSpring', q0);
    return { travel: q0, springN: rest.springN + (target - rest.support) / mr, stopN: rest.stopN, onStop: rest.stopN > 0 };
  }
  let lo = q0;
  let hi = rc.corner.axle.travel.bumpM;
  if (forces(hi).support < target) {
    const f = forces(hi);
    return { travel: hi, springN: f.springN, stopN: f.stopN, onStop: true };
  }
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (forces(mid).support < target) lo = mid;
    else hi = mid;
  }
  const q = (lo + hi) / 2;
  const f = forces(q);
  return { travel: q, springN: f.springN, stopN: f.stopN, onStop: f.stopN > 0 };
}
