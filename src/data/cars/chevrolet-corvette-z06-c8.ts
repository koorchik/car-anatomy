// Chevrolet Corvette Z06 (C8) with the LT6 and the eight-speed dual-clutch gearbox, the American car. The mass is
// Chevrolet Europe's: 1789 kg in running order for the lightest coupé, less the driver of 75 kg in that figure, 1714 kg.
// No document gives an American kerb mass: GM's release of 2021 prints 3434 lb (1561 kg), but as the DRY weight of the
// lightest car, the Z07 on carbon wheels, and the 3666 lb (1663 kg) Car and Driver weighed are seen only as others quote
// them. The European car has less power (646 hp) and 300 km/h, so the power and the top speed stay the American
// car's. The weight split is the oil page's own figure. Wheelbase and tracks (107.2, 66.3 and 66.1 in) are the GM
// release's, tyres and top speed (195 mph) Wikipedia's. The road load is the EPA
// coast-down of the 2023 Z06: EPA lists two test cars, and this is the one with the lower drag (C 0.0176 against
// 0.0227 lbf/mph²); which of them carries the Z07 package is our guess. docs/vehicle-model.md weighs it: the MY2025
// list's carbon-aero rows share the other car's A and B, but on this row the lap's top speed is 9 % over 195 mph.

import { defineCar } from '../../vehicle/define-car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/cars.ts';

export const CAR = defineCar({
  id: 'chevrolet-corvette-z06-c8',
  name: 'Chevrolet Corvette Z06 (C8)',
  years: '2023-',
  engine: 'v8-flat/corvette-z06-c8-lt6',
  gearbox: null,
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'mid' },
  massKg: 1714,
  massBasis: 'kerb',
  drive: 'rwd',
  body: { frontShare: 0.4, cgHeightM: CG_CLASS_M.sports, cgKnown: { method: 'class' }, wheelbaseM: 2.722, trackFrontM: 1.685, trackRearM: 1.678, inertia: null, seat: null },
  tyre: { size: '275/30 ZR20', sizeRear: '345/25 ZR21', id: 'street' },
  roadLoad: { a: 163.7, b: 7.244, c: 0.392, source: 'EPA test car list MY2023 (23-testcar-2024-05-17_0.xlsx): CORVETTE Z06, 5.5 L, 8DCT, vehicle 551PYE2173' },
  aero: null,
  published: { vmaxKmh: 314, vmaxLimited: false, vmaxGear: null, zeroTo100S: null },
  ...statedOf(STATED, 'chevrolet-corvette-z06-c8'),
});
