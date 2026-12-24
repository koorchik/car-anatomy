// A random gearbox for the designer's 'Random' (the plan of one layout: the actions every designer shares), as the
// engine and suspension designers have their random ones. The car comes from a real body the designer offers (one of
// the catalogue copies), so the box always has a sensible engine, mass and tyres to drive; the box itself is anything
// the designer allows, from plausible to weird. resolveGearboxDesign keeps every value within its limits, so the design
// always builds; poor engineering is left for the diagnoses to find.

import { t } from '../i18n/t.ts';
import { resolveGearboxDesign } from './constraints.ts';
import {
  CLUTCH_KINDS, DAMPER_CHOICES, DIFF_CHOICES, FACING_KINDS, GEAR_COUNTS, SYNCHRO_MATERIALS, type ConeCount, type GearboxDesign, type GearboxType,
} from './design.ts';
import { withGearboxType } from './presets.ts';

/** The types in the proportion a random box picks them: mostly the manual boxes most cars have. */
const TYPES: readonly GearboxType[] = ['layshaft', 'layshaft', 'transaxle', 'transaxle', 'dct', 'dog'];

/**
 * A random design on one of `bodies` (designs whose car, engine and road load it keeps). `random` returns 0..1, so the
 * tests can seed it.
 * @source gearboxes/designer-starts
 */
export function randomGearboxDesign(bodies: readonly GearboxDesign[], random: () => number = Math.random): GearboxDesign {
  if (!bodies.length) throw new Error('a random gearbox needs a body to ride on');
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const between = (a: number, b: number): number => a + (b - a) * random();
  // To the step, without the float's tail (0.35000000000000003), which the link and the fields would carry.
  const round = (v: number, step: number): number => Number((Math.round(v / step) * step).toFixed(6));
  const body = pick(bodies);
  const type = pick(TYPES);
  const start = withGearboxType({ ...body, factory: null }, type);
  const counts = GEAR_COUNTS[type];
  const gears = counts.min + Math.floor(random() * (counts.max - counts.min + 1));
  const firstRatio = round(between(2.2, 5.2), 0.01);
  // A layshaft box has a direct top gear about half the time, as many real ones do.
  const direct = type === 'layshaft' && random() < 0.5;
  const module = round(between(1.75, 3), 0.25);
  return resolveGearboxDesign({
    ...start,
    name: t('Випадкова коробка'),
    gears,
    ratios: Array(gears).fill(null),
    pairs: Array(gears).fill(null),
    mainPair: null,
    reverse: null,
    finalPair: null,
    firstRatio,
    topRatio: direct ? 1 : round(between(0.6, 1.05), 0.01),
    directGear: direct ? gears : 0,
    progression: round(between(0, 0.8), 0.05),
    reverseRatio: round(between(3, 4.5), 0.01),
    finalDrive: round(between(2.8, 4.8), 0.01),
    module,
    lowModule: module + round(between(0, 0.5), 0.25),
    pressureAngle: pick([17.5, 20, 20, 20, 22.5, 25]),
    helix: type === 'dog' ? 0 : Math.round(between(0, 32)),
    faceWidth: Math.round(between(14, 26)),
    centreMm: Math.round(between(70, 96)),
    cones: Array.from({ length: gears }, () => pick<ConeCount>([1, 1, 2, 3])),
    synchroMaterial: pick(SYNCHRO_MATERIALS),
    coneAngle: round(between(6, 8), 0.5),
    roofAngle: Math.round(between(100, 130)),
    shiftForceN: round(between(400, 1000), 50),
    dogs: Math.round(between(3, 6)),
    dogBacklashDeg: Math.round(between(15, 35)),
    clutch: type === 'dct' ? 'wet' : pick(CLUTCH_KINDS),
    clutchMm: Math.round(between(190, 260)),
    clampN: round(between(4000, 10000), 100),
    facing: pick(FACING_KINDS),
    damper: pick(DAMPER_CHOICES),
    diff: pick(DIFF_CHOICES),
    lockDrive: round(between(0.1, 0.6), 0.05),
    lockCoast: round(between(0.1, 0.6), 0.05),
    preloadNm: round(between(0, 120), 10),
    tbr: round(between(1.5, 4), 0.1),
    factory: null,
  });
}
