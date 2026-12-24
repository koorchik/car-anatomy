// One change from the designer's panel (gearbox plan, honesty and links; stage K9b), as editDesign is for the engine:
// it knows which derived and hand-set values a change makes stale. Every change from the panel goes through here.
//
// - Teeth set by hand (a catalogue copy's, or a gearbox page's panel) belong to the ratios, modules, helix and centre
//   distance they were cut for. A change of one of those hands the pairs it touches back to the picker, each keeping
//   its ratio as a typed-in one, so a copy of the E30's box with a coarser module still has the E30's ratios. A pair the
//   picker cannot cut at the new module keeps its teeth (module-fit.ts). A wider face only widens the hand-set pairs.
// - The first engineering change (anything but the name) drops the factory record: from then on the model's figures
//   stand alone, and a name out of the catalogue says that the box is changed (changedName).

import { drivenSize, resolveGearboxDesign } from './constraints.ts';
import type { GearboxDesign, PairSetting } from './design.ts';
import { isModuleKey, mainPickable, moduleAsked, pickedAt, recut } from './module-fit.ts';
import { changedName, withGearboxType } from './presets.ts';
import { faceFor, handRatios, speedPart, type WidePart } from './to-spec.ts';

/** Changes that do not touch the engineering. */
const COSMETIC: ReadonlySet<keyof GearboxDesign> = new Set(['name']);

/** @source gearboxes/designer-limits */
const widen = (d: GearboxDesign, p: PairSetting, part: WidePart): PairSetting => ({ ...p, faceWidth: Math.min(14 * p.module, Math.max(6 * p.module, faceFor(d, part))) });

/** @source gearboxes/designer-starts */
export function editGearboxDesign(d: GearboxDesign, asked: Partial<GearboxDesign>): GearboxDesign {
  const patch = { ...asked };
  // A module no pair of the box can be cut at stops at the last one they can.
  for (const key of Object.keys(patch)) if (isModuleKey(key) && Number.isFinite(patch[key])) patch[key] = moduleAsked(d, key, patch[key]!);
  const name = patch.name ?? changedName(d.name);
  if (patch.type !== undefined && patch.type !== d.type) return { ...withGearboxType({ ...d, ...patch }, patch.type), name };
  const next: GearboxDesign = { ...d, ...patch, ratios: [...(patch.ratios ?? d.ratios)], pairs: [...(patch.pairs ?? d.pairs)], cones: [...(patch.cones ?? d.cones)] };
  const has = (key: keyof GearboxDesign): boolean => key in patch && patch[key] !== d[key];
  const n = d.gears;
  // The ratio a hand-set pair gives its gear now, before anything changes.
  const kept = handRatios(d);
  const release = (i: number): void => {
    if (!next.pairs[i]) return;
    next.ratios[i] = kept[i] ?? next.ratios[i] ?? null;
    next.pairs[i] = null;
  };
  const releaseAll = (): void => {
    for (let i = 0; i < n; i++) release(i);
  };

  if (has('gears')) {
    // Whole gears; resolveGearboxDesign keeps the count within its range.
    const m = Math.max(1, Math.min(64, Math.round(Number.isFinite(next.gears) ? next.gears : n)));
    next.gears = m;
    next.ratios = Array(m).fill(null);
    next.pairs = Array(m).fill(null);
    next.cones = Array.from({ length: m }, (_, i) => d.cones[i] ?? 1);
    if (d.directGear === n) next.directGear = m;
    else if (next.directGear > m) next.directGear = 0;
  } else {
    if (has('firstRatio')) {
      next.pairs[0] = null;
      next.ratios[0] = null;
    }
    if (has('topRatio')) {
      next.pairs[n - 1] = null;
      next.ratios[n - 1] = null;
    }
    if (has('progression')) {
      for (let i = 1; i < n - 1; i++) {
        next.pairs[i] = null;
        next.ratios[i] = null;
      }
    }
    if (has('directGear')) releaseAll();
    if ('ratios' in patch) d.ratios.forEach((r, i) => r !== next.ratios[i] && (next.pairs[i] = null));
    // The gears a module cuts: the picker's where it can, else the same teeth at the new module.
    const cut = (key: 'module' | 'lowModule', gears: number[]): void => {
      const picked = pickedAt(d, key, next[key]);
      for (const i of gears) {
        const same = !picked.includes(i) && next.pairs[i] ? recut(next, next.pairs[i]!, next[key]) : null;
        if (same) next.pairs[i] = same;
        else release(i);
      }
    };
    if (has('module')) cut('module', Array.from({ length: n - 1 }, (_, i) => i + 1));
    if (has('lowModule')) {
      cut('lowModule', [0]);
      next.reverse = null;
    }
    if (has('mainModule')) {
      const same = d.type === 'layshaft' && d.mainPair && !mainPickable(d, next.mainModule) ? recut(next, d.mainPair, next.mainModule) : null;
      if (same) next.mainPair = same;
      else if (d.type === 'layshaft') {
        releaseAll();
        next.mainPair = null;
      } else next.finalPair = null;
    }
    if (has('helix') || has('pressureAngle') || has('centreMm')) {
      releaseAll();
      next.mainPair = null;
      next.reverse = null;
      if (!has('centreMm')) next.finalPair = null;
    }
    if (has('faceWidth')) {
      next.pairs = next.pairs.map((p, i) => (p ? widen(next, p, speedPart(next, i + 1)) : null));
      if (next.mainPair) next.mainPair = widen(next, next.mainPair, 'main');
      if (next.reverse) next.reverse = { ...next.reverse, faceWidth: faceFor(next, 'low') };
      if (next.finalPair) next.finalPair = { ...next.finalPair, faceWidth: faceFor(next, 'final') };
    }
  }
  if (has('reverseRatio')) next.reverse = null;
  if (has('finalDrive')) next.finalPair = null;
  if (has('drive') && (next.type === 'transaxle' || next.type === 'dct')) {
    next.finalPair = null;
    // A crown wheel's module or a helical pair's: the 911's and the Civic's, or the PDK record's crown wheel.
    if (!('mainModule' in patch)) next.mainModule = next.drive === 'rwd' ? (next.type === 'dct' ? 3.5 : 6.5) : 2.5;
  }
  if ((has('car') || has('drive')) && !('tyreSize' in patch)) next.tyreSize = drivenSize(next.car, next.drive);
  // The first engineering change hands over from the factory record to the model's own figures. A patch that sets a
  // value it already has (a panel echoing its own state) changes nothing and keeps the record.
  const changed = (key: keyof GearboxDesign): boolean => JSON.stringify(patch[key]) !== JSON.stringify(d[key]);
  if ((Object.keys(patch) as Array<keyof GearboxDesign>).some((key) => !COSMETIC.has(key) && changed(key))) Object.assign(next, { factory: null, name });
  return resolveGearboxDesign(next);
}
