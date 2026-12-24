// The designs #/suspensions/designer/from/<id> opens: a preset, a car of the suspension pages, or the typical car a
// page's own corner stands for, by the id each has in its own address. So 'Change in the designer' of a page says where
// it starts in words, and the designer can name the car it holds, from the address and after a reload alike.

import { CARS } from '../../data/cars.ts';
import { SUSPENSION_PAGES } from '../../data/suspensions.ts';
import { t } from '../../i18n/t.ts';
import { sameDesign } from '../../suspension-designer/constraints.ts';
import type { ChassisDesign } from '../../suspension-designer/design.ts';
import { pageDesign } from '../../suspension-designer/from-setup.ts';
import { carName } from '../../suspension-designer/page-cars.ts';
import { chassisPreset } from '../../suspension-designer/presets.ts';
import { pageName } from '../suspensions/pages.ts';

export interface DesignStart {
  design: ChassisDesign;
  /** What the panel says of it as it opens. */
  note: string;
}

const PAGE_CARS = SUSPENSION_PAGES.flatMap((page) => page.cars);

export function designStart(id: string): DesignStart | null {
  const preset = chassisPreset(id);
  if (preset) return { design: preset.design(), note: preset.note };
  const car = PAGE_CARS.find((c) => c.link.car === id);
  if (car) return { design: car.design, note: t('{car} зі сторінки підвіски. Чого виробник не публікує, те типове: точки кріплення, пружини, амортизатори.', { car: carName(car) }) };
  const page = SUSPENSION_PAGES.find((p) => p.id === id);
  return page ? { design: pageDesign(page, null), note: t('Типове авто сторінки «{page}».', { page: pageName(page.id) }) } : null;
}

/**
 * The real car a design is of, and whether it is still as it came; null for a design of no car. A car with a record
 * keeps its id through every change (ChassisDesign.car); another is known by its design alone, or as `from`, the design
 * the visitor started with.
 */
export function carOfDesign(design: ChassisDesign, from: ChassisDesign = design): { name: string; changed: boolean } | null {
  if (design.car) {
    const start = chassisPreset(design.car)?.design() ?? PAGE_CARS.find((c) => c.link.car === design.car)?.design;
    return { name: CARS[design.car]?.name ?? design.car, changed: !start || !sameDesign(start, design) };
  }
  const car = PAGE_CARS.find((c) => !c.design.car && sameDesign(c.design, from));
  return car ? { name: carName(car), changed: !sameDesign(car.design, design) } : null;
}
