// The chassis of a K2 car (stage V2c2): the suspension section's own (CHASSIS_CATALOGUE), or, for a car that section does
// not have yet, a stand-in of typical axles with the layouts below on the record's mass, wheelbase, tracks and tyres. A
// stand-in is not the car's suspension: its hardpoints, springs, dampers and bars are the designer's typical ones, so a
// page may show how the car's drive pushes and turns it, but no figure of its suspension. The height of its centre of
// mass is the record's too, and a record without one stands at a passenger car's: a scene of the drivetrains section asks
// for its own (cgHeightOf, drive-layouts.ts) in K2Figures.cgHeightM, 0.72 m for the Land Cruiser. It goes the day the car gets
// its file in src/data/chassis/.

import { catalogueEntry } from '../suspension-designer/catalogue.ts';
import type { ChassisDesign } from '../suspension-designer/design.ts';
import { figuresDesign, recordFigures, type CarFigures } from '../suspension-designer/page-cars.ts';
import { carById } from './cars.ts';

/** Layouts of the stand-ins, front and rear, by shared car id. */
const STAND_INS: Readonly<Record<string, CarFigures['layouts']>> = {
  // An independent front axle and a solid rear one on links (its AwdCar record): the kind of locator is typical.
  'toyota-land-cruiser-100': ['double-wishbone', 'live-axle'],
  // MacPherson struts in front and double wishbones behind: Toyota (GB)'s launch release of 2020, the record's source.
  'toyota-gr-yaris': ['macpherson', 'double-wishbone'],
  // Five links a side in front on all three. Behind, the newer Q5 has five as well; the other two have a trapezoidal lower arm
  // with an upper arm and a tie rod, to which two wishbones and a toe link are the designer's nearest.
  'audi-q5-8r': ['multilink', 'double-wishbone'],
  'audi-q5-fy': ['multilink', 'multilink'],
  'porsche-macan-95b': ['multilink', 'double-wishbone'],
  // MacPherson struts in front, a multi-link axle behind: Ford of Europe's technical specifications of the car, its record's source.
  'ford-focus-rs-mk3': ['macpherson', 'multilink'],
  // Trailing arms on torsion bars at all four wheels (its record): the section draws no car with steered ones.
  'luaz-969m': ['trailing-arm', 'trailing-arm'],
};

const made = new Map<string, ChassisDesign>();

/** The chassis design of a car, the same object on every call; undefined for a car with neither. */
export function k2ChassisDesign(id: string): ChassisDesign | undefined {
  const entry = catalogueEntry(id);
  if (entry) return entry.design;
  const car = carById(id);
  if (!car || !Object.hasOwn(STAND_INS, id)) return undefined;
  if (!made.has(id)) made.set(id, { ...figuresDesign(recordFigures(car, STAND_INS[id]!)), tyre: car.tyre.id });
  return made.get(id);
}

/** Whether the car's chassis here is a stand-in, so a page can say so. */
export const isStandIn = (id: string): boolean => !catalogueEntry(id) && !!k2ChassisDesign(id);
