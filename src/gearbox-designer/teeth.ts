// The designer's teeth (gearbox plan, what the designer derives): every pair the ladder asks for, picked by gear-pick.ts at the
// shared centre distance with the pair's own module, the profile shift for small gears, the reverse with its idler,
// and a transaxle's final drive. A pair set by hand is taken as it is.
//
// - A helical pair's helix is what closes the shared centre distance; the picker looks within HELIX_SPREAD of the
//   nominal angle and prefers coprime teeth.
// - A spur pair has no helix to give: its tooth sum must span the centre distance as it is, and a profile shift sum of
//   up to ±1 lets it reach the sums next to 2a/m_n. So spur ratios sit on a coarser grid: the real compromise of
//   racing boxes.
// - Shift on the smaller gear: the least that keeps the generating rack from undercutting it (gear-geometry.ts
//   undercut()), which at 20° on a spur gear is the plan's x = max(0, (17 − z)/17), and its negative on the mate, so
//   the centre distance stays. No picked gear is undercut: a mate that would be takes its own limit, and two small
//   gears of a helical pair get a positive shift sum and the helix that then closes the centre.
// - Shared gears are one unknown: the reverse idler meshes both reverse gears with one module and one helix, and its
//   own axis follows from its two centre distances (layouts/*.ts place it).
//
// Picks are cached: the sensitivity checks run the model twice per control, and most controls leave the teeth alone.

import { centreDistance, helixForCentre, shiftSumForCentre, undercut } from '../drivetrain/gear-geometry.ts';
import { gcd, type PairPick } from '../drivetrain/gear-pick.ts';
import { Degrees, Millimetres, RAD_PER_DEG } from '../shared/units.ts';
import { HELIX_SPREAD, MAX_HELIX, MAX_TEETH, MIN_TEETH, type FinalSetting, type PairSetting, type ReverseSetting } from './design.ts';

/** A pair as the layout gets it, with what the picker made of it. */
export interface PickedPair extends PairSetting {
  /** z2/z1. */
  ratio: number;
  /** What the pair was asked for; null for a pair set by hand. */
  target: number | null;
  /** Distance between the reachable ratios around the target (gear-pick.ts); Infinity outside the grid or by hand. */
  step: number;
  coprime: boolean;
  hand: boolean;
}

/**
 * Least profile shift with which the generating rack does not undercut this gear, signed (gear-geometry.ts undercut()).
 * @source gearboxes/undercut
 */
export const undercutLimit = (teeth: number, helix: number, pressureAngle: number): number => undercut(teeth, 0, Degrees(helix), Degrees(pressureAngle)).minShift;

const upToThousandth = (v: number): number => Math.ceil(v * 1000 - 1e-6) / 1000;

/**
 * Undercut-free shift of a small gear, rounded up to a thousandth: the rack's limit at this pressure angle and helix,
 * and none for a gear that needs none. At 20° on a spur gear it is the plan's x = max(0, (17 − z)/17) to within 0.004.
 * @source gearboxes/undercut
 */
export const smallGearShift = (teeth: number, helix = 0, pressureAngle = 20): number => Math.max(0, upToThousandth(undercutLimit(teeth, helix, pressureAngle)));

/** Fewest teeth an unshifted gear has without undercut at this pressure angle and helix (spur: 17 at 20°, 22 at 17.5°). */
export function unshiftedMinTeeth(pressureAngle: number, helix = 0): number {
  let z = MIN_TEETH;
  while (undercut(z, 0, Degrees(helix), Degrees(pressureAngle)).undercut) z++;
  return z;
}

/**
 * A pair's two shifts for a shift sum, or null when no split keeps both gears clear of undercut. The smaller gear
 * gets its undercut-free shift and the mate its negative; a positive sum goes half to each gear, a negative one to the
 * larger gear. A mate that would then be undercut takes its own limit, and the smaller gear the rest.
 * @source gearboxes/undercut
 */
export function pairShift(teeth: [number, number], sum = 0, helix = 0, pressureAngle = 20): [number, number] | null {
  const small = teeth[0] <= teeth[1] ? 0 : 1;
  const x = smallGearShift(teeth[small], helix, pressureAngle);
  let xs = sum >= 0 ? x + sum / 2 : x;
  let xb = sum - xs;
  const limitBig = undercutLimit(teeth[1 - small]!, helix, pressureAngle);
  if (xb < limitBig) {
    xb = upToThousandth(limitBig);
    xs = sum - xb;
  }
  if (xs < undercutLimit(teeth[small], helix, pressureAngle) - 1e-9) return null;
  // Plain 0, never −0, which toEqual and snapshots tell apart.
  const zero = (v: number): number => (v === 0 ? 0 : v);
  return small === 0 ? [zero(xs), zero(xb)] : [zero(xb), zero(xs)];
}

/** The helix range the picker searches around a nominal angle, degrees; [0, 0] for spur. */
export const helixRange = (nominal: number): [number, number] =>
  nominal === 0 ? [0, 0] : [Math.max(0, nominal - HELIX_SPREAD), Math.min(MAX_HELIX, nominal + HELIX_SPREAD)];

export interface CylRequest {
  /** Driven over driving teeth, > 0. */
  ratio: number;
  centreMm: number;
  module: number;
  /** Nominal helix, degrees; 0 is spur. */
  helix: number;
  pressureAngle: number;
  faceWidth: number;
}

/** A candidate pair with the shift sum that closes the centre distance and its two shifts. */
type Candidate = PairPick & { shiftSum: number; shift: [number, number] };

/** Ratios closer than this count as the same (gear-pick.ts). @source gearboxes/numerics */
const EXACT = 1e-12;

/** Nearest first; the grid step around the target, as gear-pick.ts measures it. */
function nearest(found: Candidate[]): { pick: Candidate; step: number } | null {
  if (!found.length) return null;
  const exact = found.some((p) => Math.abs(p.error) <= EXACT);
  const below = Math.max(...found.filter((p) => p.error < -EXACT).map((p) => p.ratio));
  const above = Math.min(...found.filter((p) => p.error > EXACT).map((p) => p.ratio));
  const step = Number.isFinite(below) && Number.isFinite(above) ? (above - below) / (exact ? 2 : 1) : Infinity;
  const pick = [...found].sort((p, q) => Math.abs(p.error) - Math.abs(q.error) || Math.abs(p.shiftSum) - Math.abs(q.shiftSum) || p.teeth[0] - q.teeth[0])[0]!;
  return { pick, step };
}

/**
 * A candidate with its shifts, or null when it cannot be cut without undercut. A spur pair's shift sum is the one
 * that closes the centre distance. Two small gears of a helical pair may both need a positive shift: then the pair
 * takes the sum of their limits and the helix that closes the centre with it, if that helix stays in the range.
 */
function withShifts(p: PairPick, shiftSum: number, req: CylRequest): Candidate | null {
  const alpha = req.pressureAngle;
  const shift = pairShift(p.teeth, shiftSum, p.helix, alpha);
  if (shift) return { ...p, shiftSum, shift };
  if (p.helix === 0) return null;
  const small = p.teeth[0] <= p.teeth[1] ? 0 : 1;
  const sum = smallGearShift(p.teeth[small], p.helix, alpha) + upToThousandth(undercutLimit(p.teeth[1 - small]!, p.helix, alpha));
  const helix = helixForCentre(Millimetres(req.centreMm), Millimetres(req.module), p.teeth[0], p.teeth[1], Degrees(alpha), sum);
  const [lo, hi] = helixRange(req.helix);
  if (!(helix >= lo - 1e-9 && helix <= hi + 1e-9)) return null;
  const shifted = pairShift(p.teeth, sum, helix, alpha);
  return shifted ? { ...p, helix, shiftSum: sum, shift: shifted } : null;
}

/**
 * Candidates of one request that can be cut without undercut, coprime when there are any, else all; of each tooth
 * sum the centre distance allows (as gear-pick.ts pairCandidates allows them) only the nearest on each side of the
 * target and an exact one. Within a sum the ratio falls as the driving gear grows, so the nearest pair overall and the
 * neighbours that set the grid step are always among these: the same pick as from the whole list, from a few dozen
 * pairs instead of hundreds (tests/gearbox-designer 7 times it). A spur pair asks for the one sum its shift sum closes.
 */
function candidates(req: CylRequest, shiftSum: number, onlySum?: number): Candidate[] {
  const alpha = req.pressureAngle;
  const [lo, hi] = helixRange(req.helix);
  const spur = lo === 0 && hi === 0;
  const scan = (coprimeOnly: boolean): Candidate[] => {
    const found: Candidate[] = [];
    for (let sum = onlySum ?? 2 * MIN_TEETH; sum <= (onlySum ?? 2 * MAX_TEETH); sum++) {
      const helix = spur ? Degrees(0) : helixForCentre(Millimetres(req.centreMm), Millimetres(req.module), 1, sum - 1, Degrees(alpha), shiftSum);
      const fits = spur
        ? Math.abs(centreDistance(Millimetres(req.module), 1, sum - 1, Degrees(0), Degrees(alpha), shiftSum) - req.centreMm) < 1e-6
        : Number.isFinite(helix) && helix >= lo - 1e-9 && helix <= hi + 1e-9;
      if (!fits) continue;
      const first = Math.max(MIN_TEETH, sum - MAX_TEETH);
      const last = Math.min(MAX_TEETH, sum - MIN_TEETH);
      const ideal = Math.floor(sum / (1 + req.ratio));
      /** The first pair that can be cut walking from z1 by dz; exact ones on the way are kept too. */
      const walk = (from: number, dz: 1 | -1): void => {
        for (let z1 = from; z1 >= first && z1 <= last; z1 += dz) {
          const z2 = sum - z1;
          const coprime = gcd(z1, z2) === 1;
          if (coprimeOnly && !coprime) continue;
          const ratio = z2 / z1;
          const c = withShifts({ teeth: [z1, z2], ratio, error: ratio - req.ratio, helix, coprime, step: Infinity }, shiftSum, req);
          if (!c) continue;
          found.push(c);
          if (Math.abs(c.error) > EXACT) return;
        }
      };
      walk(Math.min(last, ideal), -1);
      walk(Math.max(first, ideal + 1), 1);
    }
    return found;
  };
  const found = scan(true);
  return found.length ? found : scan(false);
}

/** Spur tooth sums the centre distance allows with a shift sum within ±1, and that sum. */
export function spurSums(centreMm: number, module: number, pressureAngle: number): Array<{ sum: number; shiftSum: number }> {
  const z0 = (2 * centreMm) / module;
  const out: Array<{ sum: number; shiftSum: number }> = [];
  for (let sum = Math.floor(z0) - 2; sum <= Math.ceil(z0) + 2; sum++) {
    if (sum < 2 * MIN_TEETH) continue;
    const exact = Math.abs((module * sum) / 2 - centreMm) < 1e-9;
    const shiftSum = exact ? 0 : shiftSumForCentre(Millimetres(centreMm), Millimetres(module), 1, sum - 1, Degrees(0), Degrees(pressureAngle));
    if (Number.isFinite(shiftSum) && Math.abs(shiftSum) <= 1) out.push({ sum, shiftSum });
  }
  return out;
}

const pairCache = new Map<string, PickedPair | null>();
/** @source gearboxes/numerics */
const remember = <T>(cache: Map<string, T>, key: string, make: () => T): T => {
  const hit = cache.get(key);
  if (hit !== undefined || cache.has(key)) return hit as T;
  const v = make();
  if (cache.size > 4000) cache.clear();
  cache.set(key, v);
  return v;
};

/** The pair of a speed or of the constant mesh at the shared centre distance; null when none fits. @source gearboxes/tooth-pick */
export function pickCylPair(req: CylRequest): PickedPair | null {
  const key = `${req.ratio}|${req.centreMm}|${req.module}|${req.helix}|${req.pressureAngle}|${req.faceWidth}`;
  return remember(pairCache, key, () => {
    const spur = (): Candidate[] =>
      spurSums(req.centreMm, req.module, req.pressureAngle).flatMap(({ sum, shiftSum }) =>
        candidates({ ...req, helix: 0 }, shiftSum, sum),
      );
    // A nominal helix of a few degrees may leave no whole tooth sum inside its narrow range: then the pair goes spur.
    let found = req.helix === 0 ? spur() : candidates(req, 0);
    if (!found.length && req.helix < HELIX_SPREAD) found = spur();
    const best = nearest(found);
    if (!best) return null;
    const teeth: [number, number] = [best.pick.teeth[0], best.pick.teeth[1]];
    return {
      teeth, module: req.module, faceWidth: req.faceWidth, shift: [best.pick.shift[0], best.pick.shift[1]],
      ratio: teeth[1] / teeth[0], target: req.ratio, step: best.step, coprime: gcd(teeth[0], teeth[1]) === 1, hand: false,
    };
  });
}

/** A pair set by hand, as the layouts get it. */
export const handPair = (p: PairSetting): PickedPair => ({
  teeth: [p.teeth[0], p.teeth[1]], module: p.module, faceWidth: p.faceWidth, shift: [p.shift[0], p.shift[1]],
  ratio: p.teeth[1] / p.teeth[0], target: null, step: Infinity, coprime: gcd(p.teeth[0], p.teeth[1]) === 1, hand: true,
});

// ---- Reverse ----

/** The layouts' shafts are steel of 0.4 times the centre distance across (layouts/layshaft.ts): their radius. @source gearboxes/shaft-stiffness */
export const shaftRadius = (centreMm: number): number => 0.2 * centreMm;
/** Tip radius of a spur or helical gear, mm. */
const tipRadius = (teeth: number, module: number, helix: number, shift: number): number => (module * teeth) / (2 * Math.cos(helix * RAD_PER_DEG)) + module * (1 + shift);
/** Clearance between tips that never mesh, in modules. @source gearboxes/reverse-layout */
const TIP_CLEARANCE = 0.5;
/** The idler sits off the line between the shafts by at least this share of the centre distance [layout rule]. @source gearboxes/reverse-layout */
const IDLER_OFFSET = 0.4;
// The idler and a transaxle's reverse gears carry no profile shift (layouts/transaxle.ts has none for reverse), so they
// start at the fewest teeth an unshifted gear has without undercut at the design's pressure angle.

export interface PickedReverse extends ReverseSetting {
  /** Shift of each gear (layshaft only; zeros otherwise). */
  shift: number[];
  /** Magnitude of the reverse's own ratio: driven over driving, through the idler. */
  ratio: number;
  target: number | null;
  hand: boolean;
}

/** Offset of the idler's axis from the line between the two shafts, mm, or NaN when it cannot reach both gears. */
export function idlerOffset(centreMm: number, d1: number, d2: number): number {
  const t = (d1 * d1 - d2 * d2 + centreMm * centreMm) / (2 * centreMm);
  const h2 = d1 * d1 - t * t;
  return h2 > 0 ? Math.sqrt(h2) : NaN;
}

const reverseRatio = (teeth: number[]): number =>
  teeth.length === 4 ? (teeth[1]! / teeth[0]!) * (teeth[3]! / teeth[2]!) : teeth[2]! / teeth[0]!;

export const handReverse = (r: ReverseSetting, shift?: number[]): PickedReverse => ({
  teeth: [...r.teeth], module: r.module, helix: r.helix, faceWidth: r.faceWidth, shift: shift ?? (r.shift ? [...r.shift] : r.teeth.map(() => 0)),
  ratio: reverseRatio(r.teeth), target: null, hand: true,
});

/** The smallest unshifted idler clear of undercut whose axis sits at least IDLER_OFFSET·a off the shafts' line. */
function pickIdler(a: number, m: number, alpha: number, z1: number, z2: number, x1: number, x2: number): number | null {
  for (let zi = unshiftedMinTeeth(alpha); zi <= MAX_TEETH; zi++) {
    const d1 = centreDistance(Millimetres(m), z1, zi, Degrees(0), Degrees(alpha), x1);
    const d2 = centreDistance(Millimetres(m), zi, z2, Degrees(0), Degrees(alpha), x2);
    const h = idlerOffset(a, d1, d2);
    if (h >= IDLER_OFFSET * a) return zi;
  }
  return null;
}

const reverseCache = new Map<string, PickedReverse | null>();

/**
 * A reverse through one idler between two gears on the two shafts that never mesh with each other, spur: the driving
 * gear on the countershaft (layshaft) or the input shaft (transaxle), the driven one on the output shaft. Their tips
 * must clear each other at the centre distance, which caps the ratio a single idler can reach; a transaxle then turns
 * to a compound idler (two gears on one idler shaft), as the Civic and the 911 do.
 * @param ratio the reverse's own ratio (a layshaft's overall reverse over its constant-mesh ratio), magnitude.
 * @source gearboxes/reverse-layout
 */
export function pickReverse(kind: 'layshaft' | 'transaxle', ratio: number, centreMm: number, module: number, faceWidth: number, pressureAngle: number): PickedReverse | null {
  const key = `${kind}|${ratio}|${centreMm}|${module}|${faceWidth}|${pressureAngle}`;
  return remember(reverseCache, key, () => {
    const a = centreMm;
    const m = module;
    const min = kind === 'layshaft' ? MIN_TEETH : unshiftedMinTeeth(pressureAngle);
    let best: { teeth: [number, number]; err: number; shift: [number, number] } | null = null;
    for (let z1 = min; z1 <= MAX_TEETH; z1++) {
      const z2 = Math.round(ratio * z1);
      for (const zz of [z2 - 1, z2, z2 + 1]) {
        if (zz < min || zz > MAX_TEETH) continue;
        const shift: [number, number] = kind === 'layshaft' ? [smallGearShift(z1, 0, pressureAngle), smallGearShift(zz, 0, pressureAngle)] : [0, 0];
        if (tipRadius(z1, m, 0, shift[0]) + tipRadius(zz, m, 0, shift[1]) > a - TIP_CLEARANCE * m) continue;
        const err = Math.abs(zz / z1 - ratio);
        // The nearest ratio; among equals the larger gears, which carry the load on more teeth.
        if (!best || err < best.err - 1e-12 || (Math.abs(err - best.err) <= 1e-12 && z1 + zz > best.teeth[0] + best.teeth[1])) best = { teeth: [z1, zz], err, shift };
      }
    }
    const single = (b: NonNullable<typeof best>): PickedReverse | null => {
      const zi = pickIdler(a, m, pressureAngle, b.teeth[0], b.teeth[1], b.shift[0], b.shift[1]);
      if (zi === null) return null;
      return {
        teeth: [b.teeth[0], zi, b.teeth[1]], module: m, helix: 0, faceWidth, shift: [b.shift[0], 0, b.shift[1]],
        ratio: b.teeth[1] / b.teeth[0], target: ratio, hand: false,
      };
    };
    if (best && (kind === 'layshaft' || best.err / ratio <= 0.02)) {
      const s = single(best);
      if (s) return s;
    }
    if (kind === 'layshaft') return null;
    return compoundReverse(ratio, a, m, faceWidth, pressureAngle) ?? (best ? single(best) : null);
  });
}

/**
 * Whether the four gears of a compound reverse clear, by `clearance` mm, the shaft that passes through their plane
 * without meshing: the output shaft through the plane of the input gear and the first idler gear, the input shaft
 * through the plane of the second idler gear and the output gear (shafts shaftRadius() thick, gears unshifted as the
 * layout cuts them). The 911's 18/25/18/46 at 85 mm clears by 2 mm, the Civic's 19/34/20/42 at 80 mm by 3.5.
 */
export function compoundClears(teeth: readonly number[], m: number, helix: number, a: number, pressureAngle: number, clearance: number): boolean {
  const [zIn, zI1, zI2, zOut] = teeth as [number, number, number, number];
  const shaft = shaftRadius(a);
  const d1 = centreDistance(Millimetres(m), zIn, zI1, Degrees(helix), Degrees(pressureAngle));
  const d2 = centreDistance(Millimetres(m), zI2, zOut, Degrees(helix), Degrees(pressureAngle));
  const tip = (z: number) => tipRadius(z, m, helix, 0) + shaft + clearance;
  return tip(zIn) <= a + 1e-9 && tip(zOut) <= a + 1e-9 && tip(zI1) <= d2 + 1e-9 && tip(zI2) <= d1 + 1e-9;
}

/**
 * A compound idler: input gear zIn drives idler gear zI1; idler gear zI2 on the same shaft drives the output gear
 * zOut; i = (zI1/zIn)·(zOut/zI2). Every gear's tips clear the shaft that passes through its plane by 2 mm.
 * @source gearboxes/reverse-layout
 */
function compoundReverse(ratio: number, a: number, m: number, faceWidth: number, pressureAngle: number): PickedReverse | null {
  const min = unshiftedMinTeeth(pressureAngle);
  let best: { teeth: number[]; err: number; size: number } | null = null;
  for (let zIn = min; zIn <= min + 10; zIn++) {
    for (let zI2 = min; zI2 <= min + 12; zI2++) {
      for (let zI1 = min; zI1 <= min + 45; zI1++) {
        const zOut = Math.round((ratio * zIn * zI2) / zI1);
        if (zOut < min || zOut > MAX_TEETH) continue;
        const d1 = centreDistance(Millimetres(m), zIn, zI1, Degrees(0), Degrees(pressureAngle));
        const d2 = centreDistance(Millimetres(m), zI2, zOut, Degrees(0), Degrees(pressureAngle));
        const h = idlerOffset(a, d1, d2);
        if (!(h >= 0.25 * a)) continue;
        if (!compoundClears([zIn, zI1, zI2, zOut], m, 0, a, pressureAngle, 2)) continue;
        const err = Math.abs((zI1 / zIn) * (zOut / zI2) - ratio);
        const size = zI1 + zOut;
        if (!best || err < best.err - 1e-12 || (Math.abs(err - best.err) <= 1e-12 && size < best.size)) best = { teeth: [zIn, zI1, zI2, zOut], err, size };
      }
    }
  }
  if (!best) return null;
  return { teeth: best.teeth, module: m, helix: 0, faceWidth, shift: [0, 0, 0, 0], ratio: reverseRatio(best.teeth), target: ratio, hand: false };
}

// ---- A transaxle's final drive ----

export interface PickedFinal extends FinalSetting {
  kind: 'helical' | 'bevel';
  ratio: number;
  target: number | null;
  hand: boolean;
}

/** Pinion teeth the picker tries: a crown wheel's pinion has few (the 911's 9), a helical one more (the Civic's 18). @source gearboxes/final-pick */
const PINION_RANGE = { helical: [14, 22], bevel: [9, 13] } as const;
/** @source gearboxes/final-pick */
const PINION_PREFERRED = { helical: 18, bevel: 9 } as const;

/**
 * The final drive's teeth. Its centre distance is its own (a helical pair spans what its teeth and helix give; a
 * crown wheel's axis crosses the shafts), so the nearest ratio wins outright: coprime first, then the pinion nearest
 * the usual size. A helical pair carries no profile shift in the layout, so its pinion starts where it is clear of
 * undercut; a crown wheel's pinion takes the undercut-free shift.
 */
export function pickFinal(kind: 'helical' | 'bevel', ratio: number, module: number, helix: number, faceWidth: number, pressureAngle: number): PickedFinal {
  const lo = kind === 'helical' ? Math.max(PINION_RANGE.helical[0], unshiftedMinTeeth(pressureAngle, helix)) : PINION_RANGE.bevel[0];
  const hi = Math.max(lo, PINION_RANGE[kind][1]);
  let best: { teeth: [number, number]; score: number } | null = null;
  for (let zp = lo; zp <= hi; zp++) {
    const zr = Math.round(ratio * zp);
    const err = Math.abs(zr / zp - ratio);
    const score = err + (gcd(zp, zr) === 1 ? 0 : 1e-3) + Math.abs(zp - PINION_PREFERRED[kind]) * 1e-6;
    if (!best || score < best.score) best = { teeth: [zp, zr], score };
  }
  const teeth = best!.teeth;
  return {
    kind, teeth, module, faceWidth, helix: kind === 'helical' ? helix : 0, shift: kind === 'bevel' ? smallGearShift(teeth[0], 0, pressureAngle) : 0,
    ratio: teeth[1] / teeth[0], target: ratio, hand: false,
  };
}

export const handFinal = (kind: 'helical' | 'bevel', f: FinalSetting): PickedFinal => ({
  kind, teeth: [f.teeth[0], f.teeth[1]], module: f.module, faceWidth: f.faceWidth, helix: kind === 'helical' ? f.helix : 0,
  shift: kind === 'bevel' ? f.shift : 0, ratio: f.teeth[1] / f.teeth[0], target: null, hand: true,
});

/**
 * Coarsest module with which a pair of ratio u still leaves room for a pinion of MIN_TEETH at this centre distance:
 * the tooth sum 2a·cos β_lo/m must reach a little more than MIN_TEETH·(1 + max(u, 1/u)). This is the plan's "the largest gear fits
 * between the shafts": past it the big gear crowds the other shaft's pinion below the fewest teeth.
 * @source gearboxes/module-room
 */
export function maxModuleFor(u: number, centreMm: number, nominalHelix: number): number {
  const [lo] = helixRange(nominalHelix);
  // One tooth more than the fewest, and one over: a coprime ratio on the far side of the target stays on the grid.
  const need = (MIN_TEETH + 1) * (1 + Math.max(u, 1 / u)) + 1;
  return (2 * centreMm * Math.cos(lo * RAD_PER_DEG)) / need;
}

/**
 * Finest module with which the pair's big gear stays within MAX_TEETH − 1 at the smallest tooth sum the helix range
 * allows: finer still, the sum forces a gear past the most teeth the picker gives.
 * @source gearboxes/module-room
 */
export function minModuleFor(u: number, centreMm: number, nominalHelix: number): number {
  const [, hi] = helixRange(nominalHelix);
  const k = Math.max(u, 1 / u);
  return (2 * centreMm * Math.cos(hi * RAD_PER_DEG) * k) / ((1 + k) * (MAX_TEETH - 2));
}
