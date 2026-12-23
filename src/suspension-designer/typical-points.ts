// Whether an axle still has the hardpoints the model gave it: its layout's typical ones on its own tyres, and the inner
// joint typical too or, on a car whose gearbox the site knows, where that gearbox ends. A diagnosis that comes from
// those points is about the typical geometry, not about the car (diagnostics.ts).

import { catalogueEntry } from './catalogue.ts';
import { layoutDefaults } from './defaults.ts';
import { axleOf, type AxleEnd, type AxleKey, type ChassisDesign } from './design.ts';
import { typicalGeometryOn } from './tyre-fit.ts';

/** Fields of a layout's typical geometry that are a choice of parts, not hardpoints: a split knuckle brings its own axis. */
const PARTS: readonly AxleKey[] = ['knuckle', 'kingpinOffsetMm', 'kpiDeg', 'unsprungKg', 'thirdSpringNmm'];
const JOINT: readonly AxleKey[] = ['diffOutputYMm', 'diffOutputDzMm'];

/** Heights are kept in micrometres, and a tyre changed there and back may leave one. */
const SAME_MM = 0.002;

const same = (a: unknown, b: unknown): boolean => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= SAME_MM : a === b);

export function onTypicalPoints(d: ChassisDesign, end: AxleEnd): boolean {
  const a = axleOf(d, end);
  const typical = typicalGeometryOn(a.layout, end, a);
  // A strut's only free point is the inner joint; a wishbone's kingpin inclination is a hardpoint of its own.
  const parts = a.layout === 'macpherson' ? PARTS : PARTS.filter((k) => k !== 'kpiDeg');
  const own = d.car === null ? undefined : catalogueEntry(d.car)?.design;
  const car = own ? axleOf(own, end) : null;
  return (Object.keys(layoutDefaults(a.layout, end)) as AxleKey[]).every((key) => {
    if (parts.includes(key)) return true;
    if (same(a[key], typical[key])) return true;
    return JOINT.includes(key) && car !== null && same(a[key], car[key]);
  });
}
