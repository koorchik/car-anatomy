// Toyota GR Yaris, the European car of 2020 with the 261 PS G16E-GTS and the six-speed manual: the car of the
// Haldex-type coupling on the four-wheel-drive page (build order, A2). Toyota (GB)'s launch release of 2020 gives the
// kerb weight without a driver (1280 kg), the wheelbase (2558 mm), the tracks (1530 and 1560 mm), the 225/40 R18 tyres,
// the overall width and height (1805 and 1460 mm), 0-62 mph in "less than 5.5 seconds" and the electronically limited
// 143 mph (230 km/h). A limited top speed says nothing about drag, so the road load is the maker's Cd times the area
// (decision 13, the third rule): Cd 0.352 is Toyota (GB)'s figure for the 2024 facelift (the 2020 release gives none),
// and no area is published, so it is the width times the height times the calibration list's mean share
// (road-load-trim.ts, areaShare 0.8585). Toyota publishes no weight split; 60 % on the front axle is our estimate for
// a transverse engine ahead of the front axle. The timing end on the car's right is the usual Toyota transverse
// layout, not checked for the G16E.

import type { CarRecord } from '../../vehicle/car.ts';

export const CAR: CarRecord = {
  id: 'toyota-gr-yaris',
  name: 'Toyota GR Yaris',
  years: '2020-2024',
  engine: 'i3',
  gearbox: null,
  suspension: null,
  mount: { axis: 'transverse', front: 'right', position: 'front' },
  massKg: 1280,
  massBasis: 'kerb',
  drive: 'awd',
  body: { frontShare: 0.6, cgHeightM: null, wheelbaseM: 2.558, trackFrontM: 1.53, trackRearM: 1.56, inertia: null, seat: null },
  tyre: { size: '225/40 R18', id: 'street' },
  roadLoad: null,
  aero: { cd: 0.352, areaM2: 2.26 },
  published: { vmaxKmh: 230, vmaxLimited: true, vmaxGear: null, zeroTo100S: 5.5 },
  sources: ['https://media.toyota.co.uk/?p=11533', 'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240704-GR-Yaris-Tech-Specs.pdf'],
  unverified: ['body.frontShare', 'body.cgHeightM', 'aero.cd', 'aero.areaM2', 'mount.front', 'published.zeroTo100S'],
};
