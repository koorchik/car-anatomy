// One edit from the designer's panel, with what it implies for the fields that depended on the old value (the engine
// designer's editDesign and withLayout, src/designer/presets.ts). A new layout brings its typical geometry and the
// typical spring, since the old rate was chosen for another motion ratio; another tyre lifts or lowers the axle's
// hardpoints with the hub (tyre-fit.ts), unless the edit sets a height itself; a split strut knuckle brings its own
// kingpin offset and inclination; a drive that powers the rear wheels cannot keep a twist beam there, and a twist
// beam cannot stay under a driven rear axle. Everything ends in resolveChassis.

import { Degrees, Millimetres } from '../shared/units.ts';
import { SPLIT_KNUCKLE_DEFAULTS } from '../suspension/templates/macpherson.ts';
import { clampTyre, resolveChassis } from './constraints.ts';
import { axleOf, isDriven, withAxle, type AxleEnd, type ChassisDesign, type DesignLayout } from './design.ts';
import { heightsRefitted, sameTyre, typicalGeometryOn } from './tyre-fit.ts';

/** Moves one end of the car to another layout with that layout's typical geometry and a typical spring. */
export function withLayout(d: ChassisDesign, end: AxleEnd, layout: DesignLayout): ChassisDesign {
  let out = withAxle(d, end, { ...typicalGeometryOn(layout, end, clampTyre(d, end, axleOf(d, end))), layout, springNmm: null, camberDeg: Degrees(0), toeDeg: Degrees(0) });
  // A twist beam carries no half-shafts.
  if (end === 'R' && layout === 'twist-beam' && isDriven(out.drive, 'R')) out = { ...out, drive: 'fwd' };
  return resolveChassis(out);
}

/** One edit: a patch of fields of the design (suffixed keys for an axle), applied with its consequences. */
export function editChassis(d: ChassisDesign, patch: Partial<ChassisDesign>): ChassisDesign {
  let out: ChassisDesign = { ...d, ...patch };
  for (const end of ['F', 'R'] as const) {
    const before = axleOf(d, end);
    if (!sameTyre(before, axleOf(out, end))) {
      const tyre = clampTyre(out, end, axleOf(out, end));
      const moved = Object.entries(heightsRefitted(before, end, tyre)).filter(([key]) => !Object.hasOwn(patch, `${key}${end}`));
      out = withAxle(out, end, { ...tyre, ...Object.fromEntries(moved) });
    }
    const a = axleOf(out, end);
    if (a.layout !== axleOf(d, end).layout) out = withLayout(out, end, a.layout);
    if (a.knuckle !== axleOf(d, end).knuckle && a.knuckle !== 'plain') {
      const split = SPLIT_KNUCKLE_DEFAULTS[a.knuckle];
      out = withAxle(out, end, { kingpinOffsetMm: Millimetres(Math.round(split.kingpinOffsetM * 1e6) / 1e3), kpiDeg: split.kpiDeg });
    }
  }
  if (out.drive !== d.drive && out.layoutR === 'twist-beam' && isDriven(out.drive, 'R')) out = withLayout(out, 'R', 'multilink');
  return resolveChassis(out);
}
