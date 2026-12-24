// Links between sections are built from the car records, never typed into text: a record knows its engine, gearbox
// and suspensions, so an article can say where else the same car appears. Only pages that exist get a link, and
// which ones exist the caller says through a PageIndex, because sections land one by one.

import type { CarRecord } from './car.ts';
import type { BodyCarId } from '../data/ids.ts';

export type LinkSection = 'engines' | 'sump' | 'gearboxes' | 'drivetrains' | 'suspensions' | 'brakes' | 'car';

export interface CarLink {
  section: LinkSection;
  /** Page id or page/variant, suspension type or car id: what the section looks up. */
  target: string;
  /** Hash route, as in the address table of the whole-car plan. */
  href: string;
  /** A suspension's link: the axles it leads to, both when the two share the page of their type. */
  axles?: 'front' | 'rear' | 'both';
}

/** Which pages exist now, and which cars a page shows among its own. */
export interface PageIndex {
  has(section: LinkSection, target: string): boolean;
  /** Whether the page shows this car as its own (a suspension page lists its real cars); true where the index is silent. */
  lists(section: LinkSection, target: string, carId: BodyCarId): boolean;
}

/**
 * A PageIndex from one test per section; a section without one has no pages yet. `lists` says, per section, whether a
 * page shows a given car: the shell's registry knows (pageHasCar), the vehicle core does not.
 */
export function pageIndex(
  tests: Partial<Record<LinkSection, (target: string) => boolean>>,
  lists: Partial<Record<LinkSection, (target: string, carId: BodyCarId) => boolean>> = {},
): PageIndex {
  return { has: (section, target) => tests[section]?.(target) ?? false, lists: (section, target, carId) => lists[section]?.(target, carId) ?? true };
}

/** Cars whose catalogue engine is exactly this page or page/variant. */
export const carsWithEngine = (engineId: string, cars: readonly CarRecord[]): CarRecord[] => cars.filter((c) => c.engine === engineId);

/**
 * The page of one end of the car's suspension; null when its record does not say. A suspension page shows only the real
 * cars it lists: another car's id would open its typical axle under that car's name, so a car the page does not list yet
 * gets the page of its type. A page that has both of the car's axles is told which to show (`axle=`).
 */
export function suspensionHref(car: CarRecord, end: 'front' | 'rear', pages: PageIndex): string | null {
  if (!car.suspension) return null;
  const { front, rear } = car.suspension;
  const page = car.suspension[end];
  if (!pages.lists('suspensions', page, car.id)) return `#/suspensions/${page}`;
  return `#/suspensions/${page}/${car.id}${front === rear ? `?axle=${end}` : ''}`;
}

/** Where this car appears across the site, in reading order: engine, oil on track, gearbox, suspensions, the car. */
export function carLinks(car: CarRecord, pages: PageIndex): CarLink[] {
  const links: CarLink[] = [];
  const add = (section: LinkSection, target: string, href: string, axles?: CarLink['axles']): void => {
    if (pages.has(section, target)) links.push({ section, target, href, ...(axles && { axles }) });
  };
  add('engines', car.engine, `#/engines/${car.engine}`);
  add('sump', car.engine, `#/sump/${car.engine}`);
  if (car.gearbox) add('gearboxes', car.gearbox, `#/gearboxes/${car.gearbox}`);
  if (car.suspension) {
    const { front, rear } = car.suspension;
    const href = (end: 'front' | 'rear'): string => suspensionHref(car, end, pages)!;
    // One address for the two axles only when it is the type's own page, which has no axle of this car.
    if (href('front') === href('rear')) add('suspensions', front, href('front'), 'both');
    else {
      add('suspensions', front, href('front'), 'front');
      add('suspensions', rear, href('rear'), 'rear');
    }
  }
  add('car', car.id, `#/car/${car.id}`);
  return links;
}
