// Chevrolet Corvette Z06 (C8) with the LT6 and the eight-speed dual-clutch gearbox, the American car. The mass is what
// Car and Driver weighed with the fluids in, 3666 lb (1663 kg), seen only as others quote it, so it stays unverified. GM's release of 2021
// prints 3434 lb (1561 kg), the site's mass until stage F2, but as the DRY weight of the lightest car, the Z07 on carbon
// wheels; a tank, the oil and the coolant account for most of the 100 kg between the two. Chevrolet Europe's sheet gives 1789 to
// 1800 kg in running order, 1714 at least without the driver: another car, with 300 km/h in place of 195 mph, so it is not
// taken here. The weight split is the oil page's own figure. Wheelbase and tracks (107.2, 66.3 and 66.1 in) are the GM
// release's, tyres and top speed (195 mph) Wikipedia's. The road load is the EPA
// coast-down of the 2023 Z06: EPA lists two test cars, and this is the one with the lower drag (C 0.0176 against
// 0.0227 lbf/mph²); which of them carries the Z07 package is our guess. docs/vehicle-model.md weighs it: the MY2025
// list's carbon-aero rows share the other car's A and B, but on this row the lap's top speed is 9 % over 195 mph.

import type { CarRecord } from '../../vehicle/car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';

export const CAR: CarRecord = {
  id: 'chevrolet-corvette-z06-c8',
  name: 'Chevrolet Corvette Z06 (C8)',
  years: '2023-',
  engine: 'v8-flat/corvette-z06-c8-lt6',
  gearbox: null,
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'mid' },
  massKg: 1663,
  massBasis: 'kerb',
  drive: 'rwd',
  body: { frontShare: 0.4, cgHeightM: CG_CLASS_M.sports, cgKnown: { method: 'class' }, wheelbaseM: 2.722, trackFrontM: 1.685, trackRearM: 1.678, inertia: null, seat: null },
  tyre: { size: '275/30 ZR20', sizeRear: '345/25 ZR21', id: 'street' },
  roadLoad: { a: 163.7, b: 7.244, c: 0.392, source: 'EPA test car list MY2023 (23-testcar-2024-05-17_0.xlsx): CORVETTE Z06, 5.5 L, 8DCT, vehicle 551PYE2173' },
  aero: null,
  published: { vmaxKmh: 314, vmaxLimited: false, vmaxGear: null, zeroTo100S: null },
  sources: ['https://en.wikipedia.org/wiki/Chevrolet_Corvette_(C8)', 'https://www.caranddriver.com/reviews/a41411338/2023-chevrolet-corvette-z06-by-the-numbers/', 'https://news.gm.com/home.detail.html/Pages/news/us/en/2021/oct/1026-corvette-z06.html', 'https://www.epa.gov/system/files/documents/2024-05/23-testcar-2024-05-17_0.xlsx'],
  unverified: ['massKg', 'massBasis', 'body.frontShare', 'body.cgHeightM', 'roadLoad', 'published.vmaxLimited'],
};
