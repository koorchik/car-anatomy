// Toyota GR Yaris, the European car of 2020 with the 261 PS G16E-GTS and the six-speed manual: the car of the
// Haldex-type coupling on the page #/drivetrains/hang-on (build order, A2). Toyota (GB)'s launch release of 2020 gives the
// kerb weight without a driver (1280 kg), the 225/40 R18 tyres, the overall length and width (3995 and 1805 mm) and the
// electronically limited 143 mph (230 km/h). Toyota (GB)'s brochure of March 2022 for the same 257 bhp car gives the rest:
// the overhangs (830 and 605 mm), the wheelbase (2560 mm), the height (1455 mm), the tracks (1536 and 1572 mm), the
// clearance (124 mm), Cd 0.352 and 5.5 s for 0-62 mph. Toyota's 2024 sheet prints the same body in its column "Reference:
// GR Yaris 2020", so the release's rounder 2558, 1460, 1530 and 1560 mm, which the site had until stage F2, are dropped.
// A limited top speed says nothing about drag, so the road load is the maker's Cd times the area (decision 13, the third
// rule); no area is published, so it is the width times the height times the calibration list's mean share
// (road-load-trim.ts, areaShare 0.8585). Toyota publishes no weight split for this car; 60 % on the front axle is our
// estimate for a transverse engine ahead of the front axle. The timing end on the car's right is the usual Toyota
// transverse layout, not checked for the G16E. The side profile is an estimate from the silhouette.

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
  body: { frontShare: 0.6, cgHeightM: CG_CLASS_M.passenger, cgKnown: { method: 'class' }, wheelbaseM: 2.56, trackFrontM: 1.536, trackRearM: 1.572, inertia: null, seat: null },
  tyre: { size: '225/40 R18', id: 'street' },
  roadLoad: null,
  aero: { cd: 0.352, areaM2: 2.25 },
  dimensions: {
    lengthM: 3.995,
    widthM: 1.805,
    heightM: 1.455,
    frontOverhangM: 0.83,
    rearOverhangM: 0.605,
    groundClearanceM: 0.124,
    shape: 'hatch',
    profile: { bonnetFront: [0.7, 0.74], cowl: [-0.38, 0.99], roofX: [-1.2, -2.3] },
  },
  published: { vmaxKmh: 230, vmaxLimited: true, vmaxGear: null, zeroTo100S: 5.5 },
  sources: [
    'https://media.toyota.co.uk/?p=11533',
    'https://www.toyota.co.uk/content/dam/toyota/nmsc/united-kingdom/brochure-downloads/gr-yaris.pdf',
    'https://cdn.uc.assets.prezly.com/f64bd841-53eb-419f-8818-d44d4706f17e/-/inline/no/GR%20Yaris%202024_DPL_Specs%20sheet.pdf',
  ],
  unverified: [
    'body.frontShare',
    'body.cgHeightM',
    'aero.areaM2',
    'mount.front',
    'dimensions.profile',
  ],
};
