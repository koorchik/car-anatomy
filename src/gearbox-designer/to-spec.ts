// A design as the core's gearbox: its teeth (teeth.ts), the layout description a catalogue record would hold
// (layouts/layshaft.ts, layouts/transaxle.ts) with the designer's layout rules, and the GearboxSpec with the
// synchronisers of the design. The 3D, the table drive and the solver read this spec like any catalogue spec.
//
// Layout rules [estimates, after the catalogue boxes]:
// - layshaft: the direct gear sits at the front of the first sleeve with the gear below it, the other gears pair off
//   from the top down and reverse shares the last sleeve or has its own (the E30's 4–5, 2–3, 1–R);
// - transaxle: gears pair off from first up, 1–2 loose on the output shaft (their input gears are cut on the shaft),
//   the higher pairs on the input shaft, reverse on the output shaft with the odd top gear or alone (the Civic's and the
//   911's arrangement); a front-wheel-drive car has a helical final drive beside the clutch, a rear-wheel-drive one a
//   crown wheel across the shafts, placed as in those two;
// - dual-clutch and dog boxes: dct-layout.ts and dog-layout.ts (stage K10b).

import type { GearboxLayout } from '../drivetrain/catalogue.ts';
import { estimatedSynchro } from '../drivetrain/elements.ts';
import { centreDistance } from '../drivetrain/gear-geometry.ts';
import { dctSpec, type DctDesc, type DctFinalDesc } from '../drivetrain/layouts/dct.ts';
import { layshaftSpec, type LayshaftDesc, type SleeveDesc } from '../drivetrain/layouts/layshaft.ts';
import { sequentialSpec } from '../drivetrain/layouts/sequential.ts';
import { bevelSizes, transaxleSpec, type TransaxleDesc, type TransaxleSleeveDesc } from '../drivetrain/layouts/transaxle.ts';
import type { GearboxSpec, SynchroDef } from '../drivetrain/spec.ts';
import { buildGearbox, type Gearbox } from '../drivetrain/topology.ts';
import { Degrees, FrictionCoefficient, Millimetres } from '../shared/units.ts';
import {
  dctClutches, dctOutputOf, dctSleeves, dctTransfer, DCT_OUTPUT_DEG, pickDctReverse, REVERSE_OUTPUT, REVERSE_SHARES, REVERSE_SIDE,
} from './dct-layout.ts';
import { firstModuleOf, helixOf, mainTarget, targetRatios, type GearboxDesign, type SynchroMaterial } from './design.ts';
import { dogDesc, dogShifts } from './dog-layout.ts';
import {
  handFinal, handPair, handReverse, pickCylPair, pickFinal, pickReverse, type PickedFinal, type PickedPair, type PickedReverse,
} from './teeth.ts';

/** Every pair of a design, the targets they were picked for, and the constant-mesh ratio they were divided by. */
export interface DesignTeeth {
  /** Per forward gear; null for the direct gear. */
  speeds: Array<PickedPair | null>;
  /** Layshaft: the constant-mesh pair. */
  main: PickedPair | null;
  /** Null: a dog box has no reverse. */
  reverse: PickedReverse | null;
  /** Transaxle and dual-clutch box: the final drive in the case. */
  final: PickedFinal | null;
  /** Target of every forward gear's own ratio, first first. */
  targets: number[];
  /** Ratio of the constant-mesh pair (layshaft), else 1. */
  mainRatio: number;
}

/** The pairs whose face width is not the design's own: first gear and reverse, the constant-mesh pair, the final drive and its transfer pair. */
export type WidePart = 'speed' | 'low' | 'main' | 'final' | 'transfer';

/**
 * Face widths over the upper speeds' one [estimates: the site's reconstructed boxes, where first is 1.2-1.4 times as wide as
 * the upper gears, the constant-mesh pair about 1.15 and a final drive about 1.7]. The share is fixed, not the module's: a
 * coarser module of the upper gears must not make first gear any narrower, nor weaker.
 * @source gearboxes/designer-layout
 */
const FACE_SHARE: Record<WidePart, number> = { speed: 1, low: 9 / 7, main: 8 / 7, final: 1.7, transfer: 1.4 };

/** The face width of one of the box's parts, mm. */
export const faceFor = (d: Pick<GearboxDesign, 'faceWidth'>, part: WidePart): number => Math.round(d.faceWidth * FACE_SHARE[part] * 10) / 10;

/** The part a forward gear's pair belongs to: first is cut apart from the others, except in a dog box. */
export const speedPart = (d: Pick<GearboxDesign, 'type'>, gear: number): WidePart => (gear === 1 && d.type !== 'dog' ? 'low' : 'speed');

/** The ratio a pair set by hand gives a forward gear (a layshaft's through the constant-mesh pair), or null. */
export function handRatios(d: GearboxDesign): Array<number | null> {
  const main = d.type === 'layshaft' ? (d.mainPair ? d.mainPair.teeth[1] / d.mainPair.teeth[0] : null) : 1;
  return Array.from({ length: d.gears }, (_, i) => {
    const p = d.pairs[i];
    if (!p) return null;
    const own = p.teeth[1] / p.teeth[0];
    return main === null ? null : own * main;
  });
}

/**
 * Picks every pair the design leaves to the picker; throws when one cannot be picked (resolveGearboxDesign keeps a
 * resolved design clear of that).
 */
export function designTeeth(d: GearboxDesign): DesignTeeth {
  const layshaft = d.type === 'layshaft';
  const alpha = d.pressureAngle;
  const a = d.centreMm;
  const helix = helixOf(d);
  const main = !layshaft
    ? null
    : d.mainPair
      ? handPair(d.mainPair)
      : pickCylPair({ ratio: mainTarget(targetRatios(d)[0]!), centreMm: a, module: d.mainModule, helix, pressureAngle: alpha, faceWidth: faceFor(d, 'main') });
  if (layshaft && !main) throw new Error(`designer: no constant-mesh pair at ${a} mm with module ${d.mainModule}`);
  const mainRatio = main ? main.ratio : 1;
  // Hand-set pairs fix their gears' ratios; the targets of the others step away from them.
  const fixed = Array.from({ length: d.gears }, (_, i) => (d.pairs[i] ? (d.pairs[i]!.teeth[1] / d.pairs[i]!.teeth[0]) * mainRatio : null));
  const targets = targetRatios(d, fixed);
  const speeds = targets.map((target, i) => {
    if (layshaft && d.directGear === i + 1) return null;
    const hand = d.pairs[i];
    if (hand) return handPair(hand);
    const module = i === 0 ? firstModuleOf(d) : d.module;
    const pick = pickCylPair({ ratio: target / mainRatio, centreMm: a, module, helix, pressureAngle: alpha, faceWidth: faceFor(d, speedPart(d, i + 1)) });
    if (!pick) throw new Error(`designer: no pair for gear ${i + 1} (${(target / mainRatio).toFixed(3)}) at ${a} mm with module ${module}`);
    // A dog box's pairs take the shifts its layout gives them (layouts/sequential.ts), which the 3D and the figures read.
    return d.type === 'dog' ? { ...pick, shift: dogShifts(d, pick.teeth) } : pick;
  });
  let reverse: PickedReverse | null = null;
  if (d.type === 'dct') {
    const r = pickDctReverse(d, speeds[REVERSE_SHARES - 1]!, faceFor(d, 'low'));
    if (!r) throw new Error(`designer: no dual-clutch reverse for ${d.reverseRatio} at ${a} mm with module ${d.lowModule}`);
    reverse = { teeth: [...r.teeth], module: r.module, helix: 0, faceWidth: r.faceWidth, shift: [0, 0, 0], ratio: r.ratio, target: r.target, hand: false };
  } else if (d.type !== 'dog') {
    reverse = d.reverse
      ? handReverse(d.reverse)
      : pickReverse(d.type, d.reverseRatio / mainRatio, a, d.lowModule, faceFor(d, 'low'), alpha);
    if (!reverse) throw new Error(`designer: no reverse for ${d.reverseRatio} at ${a} mm with module ${d.lowModule}`);
  }
  const finalKind = d.drive === 'fwd' ? 'helical' : 'bevel';
  let final: PickedFinal | null = null;
  if (d.type === 'transaxle' || d.type === 'dct') {
    final = d.finalPair ? handFinal(finalKind, d.finalPair) : pickFinal(finalKind, d.finalDrive, d.mainModule, helix, faceFor(d, 'final'), alpha);
    // A crown wheel's face is at most a third of its cone distance.
    if (finalKind === 'bevel') final = { ...final, faceWidth: Math.min(final.faceWidth, bevelMaxFace(final.module, final.teeth[0], final.teeth[1])) };
  }
  return { speeds, main, reverse, final, targets, mainRatio };
}

/** A crown wheel's widest face: a third of its outer cone distance (layouts/transaxle.ts throws past it). */
export const bevelMaxFace = (module: number, pinion: number, crown: number): number => Math.floor((bevelSizes(Millimetres(module), pinion, crown).cone / 3) * 10) / 10;

/** Sleeve and hub width, mm [layout estimate: the E30's 20 at module 1.75]. @source gearboxes/designer-layout */
const sleeveWidth = (d: GearboxDesign): number => Math.max(14, Math.round(10 * d.module + 2));

function layshaftSleeves(n: number, direct: number): SleeveDesc[] {
  const sleeves: SleeveDesc[] = [];
  const id = (a: number | 'R', b: number | 'R' | null): string => (b === null ? String(a) : a === 'R' || (b !== 'R' && b < a) ? `${b}-${a}` : `${a}-${b}`);
  let rest = Array.from({ length: n }, (_, i) => n - i);
  if (direct) {
    const below = direct > 1 ? direct - 1 : null;
    sleeves.push({ id: id(direct, below), front: direct, back: below });
    rest = rest.filter((g) => g !== direct && g !== below);
  }
  for (let i = 0; i < rest.length; i += 2) {
    const front = rest[i]!;
    const back = rest[i + 1] ?? 'R';
    sleeves.push({ id: id(front, back), front, back });
  }
  if (rest.length % 2 === 0) sleeves.push({ id: 'R', front: 'R', back: null });
  return sleeves;
}

function transaxleSleeves(n: number): TransaxleSleeveDesc[] {
  const sleeves: TransaxleSleeveDesc[] = [];
  for (let g = 1; g <= n; g += 2) {
    const back = g + 1 <= n ? g + 1 : 'R';
    sleeves.push({ id: `${g}-${back}`, shaft: g <= 2 || back === 'R' ? 'output' : 'input', front: g, back });
  }
  if (n % 2 === 0) sleeves.push({ id: 'R', shaft: 'output', front: 'R', back: null });
  return sleeves;
}

/** The layout description of a design, as a catalogue record would hold it. */
export type DesignLayout = Exclude<GearboxLayout, { kind: 'planetary' | 'power-split' | 'cvt' }>;

/** @source gearboxes/designer-layout */
export function designLayout(d: GearboxDesign, teeth = designTeeth(d)): DesignLayout {
  const id = 'designer';
  const pair = (p: PickedPair) => ({ teeth: p.teeth, module: Millimetres(p.module), faceWidth: Millimetres(p.faceWidth), shift: p.shift });
  if (d.type === 'dog') return { kind: 'sequential', desc: dogDesc(d, teeth.speeds.map((p) => p!), sleeveWidth(d), MESH_EFFICIENCY) };
  if (d.type === 'dct') return { kind: 'dct', desc: dctLayout(d, teeth) };
  const r = teeth.reverse!;
  if (d.type === 'layshaft') {
    const desc: LayshaftDesc = {
      id,
      centreMm: Millimetres(d.centreMm),
      pressureAngle: Degrees(d.pressureAngle),
      counterHand: 'right',
      main: pair(teeth.main!),
      speeds: teeth.speeds.map((p) => (p ? pair(p) : 'direct')),
      reverse: {
        teeth: [r.teeth[0]!, r.teeth[1]!, r.teeth[2]!], module: Millimetres(r.module), helix: Degrees(r.helix), faceWidth: Millimetres(r.faceWidth),
        shift: [r.shift[0] ?? 0, r.shift[1] ?? 0, r.shift[2] ?? 0], side: 1, engage: 'synchro',
      },
      sleeves: layshaftSleeves(d.gears, d.directGear),
      sleeveWidth: Millimetres(sleeveWidth(d)),
      meshEfficiency: MESH_EFFICIENCY,
    };
    return { kind: 'layshaft', desc };
  }
  const f = teeth.final!;
  const desc: TransaxleDesc = {
    id,
    centreMm: Millimetres(d.centreMm),
    // The Civic's and the 911's places of the output shaft and the differential [layout estimates].
    outputDeg: Degrees(d.drive === 'fwd' ? 216 : 180),
    pressureAngle: Degrees(d.pressureAngle),
    inputHand: 'right',
    speeds: teeth.speeds.map((p) => ({ teeth: p!.teeth, module: Millimetres(p!.module), faceWidth: Millimetres(p!.faceWidth), shift: p!.shift })),
    reverse: {
      teeth: r.teeth.length === 4 ? [r.teeth[0]!, r.teeth[1]!, r.teeth[2]!, r.teeth[3]!] : [r.teeth[0]!, r.teeth[1]!, r.teeth[2]!],
      module: Millimetres(r.module), helix: Degrees(r.helix), faceWidth: Millimetres(r.faceWidth), side: 1, engage: 'synchro',
    },
    sleeves: transaxleSleeves(d.gears),
    sleeveWidth: Millimetres(sleeveWidth(d)),
    final:
      f.kind === 'helical'
        ? { kind: 'helical', teeth: f.teeth, module: Millimetres(f.module), faceWidth: Millimetres(f.faceWidth), centreMm: centreDistance(Millimetres(f.module), f.teeth[0], f.teeth[1], Degrees(f.helix), Degrees(d.pressureAngle)), deg: Degrees(261) }
        : { kind: 'bevel', teeth: f.teeth, module: Millimetres(f.module), faceWidth: Millimetres(f.faceWidth), shift: f.shift, side: -1 },
    meshEfficiency: MESH_EFFICIENCY,
  };
  return { kind: 'transaxle', desc };
}

/** A dual-clutch design as layouts/dct.ts describes it (dct-layout.ts has the rules). */
function dctLayout(d: GearboxDesign, teeth: DesignTeeth): DctDesc {
  const r = teeth.reverse!;
  const f = teeth.final!;
  const { sleeves, stack } = dctSleeves(d.gears);
  const final: DctFinalDesc =
    f.kind === 'helical'
      ? { kind: 'helical', pinions: [f.teeth[0], f.teeth[0]], ring: f.teeth[1], module: Millimetres(f.module), helix: Degrees(f.helix), faceWidth: Millimetres(f.faceWidth), side: 1 }
      : { kind: 'bevel', teeth: f.teeth, module: Millimetres(f.module), faceWidth: Millimetres(f.faceWidth), shift: f.shift, side: 1, transfer: dctTransfer(d, faceFor(d, 'transfer')) };
  return {
    id: 'designer',
    outputs: DCT_OUTPUT_DEG.map((deg) => ({ centreMm: Millimetres(d.centreMm), deg: Degrees(deg) })),
    pressureAngle: Degrees(d.pressureAngle),
    inputHand: 'right',
    speeds: teeth.speeds.map((p, i) => ({ teeth: p!.teeth, module: Millimetres(p!.module), faceWidth: Millimetres(p!.faceWidth), output: dctOutputOf(i + 1), shift: p!.shift, cones: d.cones[i] ?? 1 })),
    reverse: { shares: REVERSE_SHARES, teeth: [r.teeth[0]!, r.teeth[1]!, r.teeth[2]!], output: REVERSE_OUTPUT, module: Millimetres(r.module), faceWidth: Millimetres(r.faceWidth), side: REVERSE_SIDE },
    sleeves,
    sleeveWidth: Millimetres(sleeveWidth(d)),
    stack,
    clutches: dctClutches(d),
    final,
    meshEfficiency: MESH_EFFICIENCY,
  };
}

/** Rolling efficiency of every mesh, as in the catalogue records. @source gearboxes/losses */
export const MESH_EFFICIENCY = 0.99;

/**
 * Friction of the cone by its lining [estimates: brass 0.10 is research §4.3; the coatings' "more friction" is unverified].
 * @source gearboxes/synchro-example
 */
export const CONE_MU: Readonly<Record<SynchroMaterial, number>> = { brass: 0.1, molybdenum: 0.11, carbon: 0.13 };
/** The synchroniser of a gear with this many cones: its size follows the shafts (elements.ts estimatedSynchro), the rest is the design's. */
export function synchroOf(d: GearboxDesign, cones: 1 | 2 | 3): SynchroDef {
  return {
    ...estimatedSynchro(Millimetres(d.centreMm)),
    cones,
    coneHalfAngle: Degrees(d.coneAngle),
    muCone: FrictionCoefficient(CONE_MU[d.synchroMaterial]),
    chamfer: Degrees(d.roofAngle / 2),
  };
}

/** Everything in the design that changes what the 3D draws: the teeth, their places and the case. */
export function geometryKey(d: GearboxDesign): string {
  return JSON.stringify([
    d.type, d.gears, d.firstRatio, d.topRatio, d.progression, d.directGear, d.ratios, d.pairs, d.mainPair, d.reverseRatio, d.reverse,
    d.type === 'transaxle' || d.type === 'dct' ? [d.finalDrive, d.finalPair, d.drive] : null, d.module, d.lowModule, d.mainModule, d.pressureAngle, d.helix,
    d.faceWidth, d.centreMm,
    // The 3D draws a dog box's dogs and a dual-clutch box's two clutch packs.
    d.type === 'dog' ? d.dogs : null, d.type === 'dct' ? d.clutchMm : null,
  ]);
}

/** Everything the spec holds: the geometry, the synchronisers, the dogs and a dual-clutch box's clutches. */
const specKey = (d: GearboxDesign): string =>
  JSON.stringify([geometryKey(d), d.cones, d.synchroMaterial, d.coneAngle, d.roofAngle, d.type === 'dog' ? d.dogBacklashDeg : null, d.type === 'dct' ? d.clampN : null]);

function layoutSpec(layout: DesignLayout): GearboxSpec {
  switch (layout.kind) {
    case 'layshaft':
      return layshaftSpec(layout.desc);
    case 'transaxle':
      return transaxleSpec(layout.desc);
    case 'dct':
      return dctSpec(layout.desc);
    case 'sequential':
      return sequentialSpec(layout.desc);
  }
}

const specCache = new Map<string, { spec: GearboxSpec; teeth: DesignTeeth; layout: DesignLayout }>();

/** The design's spec, its teeth and its layout; the same objects for the same design, so buildGearbox's cache holds. @source gearboxes/numerics */
export function designBuild(d: GearboxDesign): { spec: GearboxSpec; teeth: DesignTeeth; layout: DesignLayout; box: Gearbox } {
  const key = specKey(d);
  let hit = specCache.get(key);
  if (!hit) {
    const teeth = designTeeth(d);
    const layout = designLayout(d, teeth);
    const base = layoutSpec(layout);
    const conesOf = (id: string): 1 | 2 | 3 => {
      const k = Number(id.slice('sync-'.length));
      return Number.isInteger(k) && k >= 1 ? (d.cones[k - 1] ?? 1) : 1;
    };
    const spec: GearboxSpec = { ...base, elements: base.elements.map((e) => (e.kind === 'synchro' ? { ...e, synchro: synchroOf(d, conesOf(e.id)) } : e)) };
    hit = { spec, teeth, layout };
    if (specCache.size > 64) specCache.clear();
    specCache.set(key, hit);
  }
  return { ...hit, box: buildGearbox(hit.spec) };
}

/** The design as the core's GearboxSpec. */
export const designToSpec = (d: GearboxDesign): GearboxSpec => designBuild(d).spec;
