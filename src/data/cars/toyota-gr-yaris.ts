// Toyota GR Yaris, the European car of 2020 with the 261 PS G16E-GTS and the six-speed manual: the car of the
// Haldex-type coupling on the page #/drivetrains/hang-on (build order, A2). Toyota (GB)'s launch release of 2020 gives the
// kerb weight without a driver (1280 kg), the wheelbase (2558 mm), the tracks (1530 and 1560 mm), the 225/40 R18 tyres,
// the overall length, width and height (3995, 1805 and 1460 mm), 0-62 mph in "less than 5.5 seconds" and the
// electronically limited 143 mph (230 km/h). A limited top speed says nothing about drag, so the road load is the
// maker's Cd times the area
// (decision 13, the third rule): Cd 0.352 is Toyota (GB)'s figure for the 2024 facelift (the 2020 release gives none),
// and no area is published, so it is the width times the height times the calibration list's mean share
// (road-load-trim.ts, areaShare 0.8585). Toyota publishes no weight split; 60 % on the front axle is our estimate for
// a transverse engine ahead of the front axle. The timing end on the car's right is the usual Toyota transverse
// layout, not checked for the G16E.
// The 2020 release gives no ground clearance: 124 mm is the 2024 facelift's (Toyota (GB)'s technical specifications of
// July 2024, which make that car 1455 mm high on a 2560 mm wheelbase, 1535 and 1565 mm tracks), so it stays unverified.
// The overhangs are published for neither; the split of the 1437 mm left of the length, and the side profile, are
// estimates from the silhouette.

import type { CarRecord } from '../../vehicle/car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';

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
  body: { frontShare: 0.6, cgHeightM: CG_CLASS_M.passenger, cgKnown: { method: 'class' }, wheelbaseM: 2.558, trackFrontM: 1.53, trackRearM: 1.56, inertia: null, seat: null },
  tyre: { size: '225/40 R18', id: 'street' },
  roadLoad: null,
  aero: { cd: 0.352, areaM2: 2.26 },
  dimensions: {
    lengthM: 3.995,
    widthM: 1.805,
    heightM: 1.46,
    frontOverhangM: 0.835,
    rearOverhangM: 0.602,
    groundClearanceM: 0.124,
    shape: 'hatch',
    profile: { bonnetFront: [0.7, 0.74], cowl: [-0.38, 0.99], roofX: [-1.2, -2.3] },
  },
  published: { vmaxKmh: 230, vmaxLimited: true, vmaxGear: null, zeroTo100S: 5.5 },
  sources: ['https://media.toyota.co.uk/?p=11533', 'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240704-GR-Yaris-Tech-Specs.pdf'],
  unverified: [
    'body.frontShare',
    'body.cgHeightM',
    'aero.cd',
    'aero.areaM2',
    'mount.front',
    'published.zeroTo100S',
    'dimensions.frontOverhangM',
    'dimensions.rearOverhangM',
    'dimensions.groundClearanceM',
    'dimensions.profile',
  ],
};
