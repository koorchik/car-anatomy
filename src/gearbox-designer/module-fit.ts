// Which modules a visitor may ask for on a box whose teeth are set by hand (a catalogue copy's). A change of module hands
// the pairs it cuts back to the picker (edit.ts), and the picker keeps to twelve teeth and to the design's helix, which
// a real first gear need not: the 911's 11/43 at 3 mm is coarser than any pair it would pick at 85 mm. So a pair the
// picker cannot cut at the asked module keeps its teeth, and the helix that closes the centre distance follows the
// module. The range the panel offers is of what the edit will give, the pairs it touches counted as cut anew, not of
// what stands now: a slider never offers a value it cannot set, and asking for coarser teeth never gives finer ones.

import { dropHandPairs, moduleRange, paramRange, reverseMaxModule, spans, type NumericKey, type Range } from './constraints.ts';
import { helixOf, type GearboxDesign, type PairSetting } from './design.ts';
import { maxModuleFor, minModuleFor } from './teeth.ts';
import { handRatios } from './to-spec.ts';

export type ModuleKey = 'module' | 'lowModule' | 'mainModule';
export const isModuleKey = (key: string): key is ModuleKey => key === 'module' || key === 'lowModule' || key === 'mainModule';

/** The panel's grid of modules, mm (constraints.ts moduleRange). @source gearboxes/numerics */
const GRID = 0.05;
const onGrid = (k: number): number => Number((k * GRID).toFixed(2));

/** The same teeth at another module, its face within 6–14 modules; null where no helix closes the centre distance. @source gearboxes/face-width-range */
export function recut(d: GearboxDesign, p: PairSetting, module: number): PairSetting | null {
  const out: PairSetting = { ...p, module, faceWidth: Math.min(14 * module, Math.max(6 * module, p.faceWidth)) };
  return spans(out, d.centreMm, d.pressureAngle) ? out : null;
}

/** Whether the picker can cut a pair of ratio `u` at this module and the design's centre distance: within paramRange's
 *  bounds, on its grid, or the resolver would pull the module on past the one asked for. */
const pickable = (d: GearboxDesign, u: number, module: number): boolean => {
  const range = moduleRange(minModuleFor(u, d.centreMm, helixOf(d)), maxModuleFor(u, d.centreMm, helixOf(d)));
  return module <= range.max + 1e-9 && module >= range.min - 1e-9;
};

/** The forward gears a module key cuts, from 0. */
const cutBy = (d: GearboxDesign, key: ModuleKey): number[] =>
  key === 'lowModule' ? [0] : key === 'module' ? Array.from({ length: d.gears - 1 }, (_, i) => i + 1) : [];

/** Whether a change of this key touches teeth set by hand. */
const touchesHand = (d: GearboxDesign, key: ModuleKey): boolean =>
  key === 'mainModule' ? d.type === 'layshaft' && d.mainPair !== null : cutBy(d, key).some((i) => d.pairs[i]);

/** Gears whose hand-set pairs the picker takes over at this module; the others keep their teeth (recut). */
export const pickedAt = (d: GearboxDesign, key: ModuleKey, module: number): number[] => {
  const main = d.mainPair ? d.mainPair.teeth[1] / d.mainPair.teeth[0] : 1;
  const ratios = handRatios(d);
  return cutBy(d, key).filter((i) => d.pairs[i] && ratios[i] !== null && pickable(d, ratios[i]! / main, module));
};

/** The box without the hand-set teeth the key's change would drop altogether. */
const handedBack = (d: GearboxDesign, key: ModuleKey): GearboxDesign => dropHandPairs(d, key === 'mainModule' ? 'all' : cutBy(d, key));

/** Whether the picker can cut the constant-mesh pair at this module once the speeds are handed back with it. */
export function mainPickable(d: GearboxDesign, module: number): boolean {
  const range = paramRange(handedBack(d, 'mainModule'), 'mainModule');
  return module >= range.min - 1e-9 && module <= range.max + 1e-9;
}

function fits(d: GearboxDesign, key: ModuleKey, module: number, free: Range): boolean {
  if (key === 'mainModule') return mainPickable(d, module) || recut(d, d.mainPair!, module) !== null;
  if (module < free.min - 1e-9 || module > free.max + 1e-9) return false;
  if (key === 'lowModule' && module > reverseMaxModule(d) + 1e-9) return false;
  const picked = pickedAt(d, key, module);
  return cutBy(d, key).every((i) => !d.pairs[i] || picked.includes(i) || recut(d, d.pairs[i]!, module) !== null);
}

/**
 * The module a change gives: the asked one where every pair it cuts can be cut at it, else the nearest to it on the way
 * back to the one that stands, which is the last.
 */
export function moduleAsked(d: GearboxDesign, key: ModuleKey, asked: number): number {
  if (!touchesHand(d, key)) return asked;
  const now = d[key];
  // The pairs not set by hand bound it as ever; those that are do not (paramRange leaves them out).
  const free = paramRange(d, key);
  const wanted = Math.min(free.max, Math.max(free.min, asked));
  if (fits(d, key, wanted, free)) return wanted;
  const dir = wanted > now ? -1 : 1;
  for (let k = dir < 0 ? Math.ceil(wanted / GRID) - 1 : Math.floor(wanted / GRID) + 1; (onGrid(k) - now) * dir < 0; k += dir) {
    if (fits(d, key, onGrid(k), free)) return onGrid(k);
  }
  return now;
}

/** The values the panel offers for a parameter, given what its change does to teeth set by hand. */
export function offeredRange(d: GearboxDesign, key: NumericKey): Range {
  const free = paramRange(d, key);
  if (key === 'centreMm') {
    // A new centre distance hands every pair back: the finest module must still reach their ratios.
    const range = paramRange(dropHandPairs(d, 'all'), key);
    return { min: Math.min(range.min, d.centreMm), max: Math.max(range.max, d.centreMm) };
  }
  if (!isModuleKey(key) || !touchesHand(d, key)) return free;
  return { min: moduleAsked(d, key, free.min), max: moduleAsked(d, key, free.max) };
}
