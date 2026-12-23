// Ford Focus RS Mk3, the European car with the 350 PS 2.3 EcoBoost and the six-speed MMT6: the car of the page on torque
// vectoring by two clutches (drivetrains plan, stage V4d). Ford of Europe's technical specifications give nearly all of
// it: the kerb weight of 1599 kg, which Ford counts with a 75 kg driver, the wheelbase, the tracks, the length, the width
// without mirrors, the height, the 235/35 R19 tyres, 266 km/h and 0-100 km/h in 4.7 s. Ford Germany's price list of
// December 2017 prints 268 km/h for the same car; we keep the release's figure.
//
// The road load is the EPA coast-down of the US car, the same engine, gearbox and final drive (4.06). Ford's own Cd is
// 0.35 (its release of March 2015), without a frontal area, so the record needs no `aero`.
//
// The height of the centre of mass follows from NHTSA's rollover risk of the RS itself, 11.1 %, a static stability
// factor of 1.40 (cg-height.ts).
//
// Not published, so estimates: the weight split (59 % in front, between the Civic Type R's 62 and what the rear drive
// adds behind), the ground clearance, how the 1743 mm beyond the wheelbase split into the overhangs, the side profile
// from the silhouette, and the timing end on the car's right, usual for Ford's transverse four-cylinder engines.

import type { CarRecord } from '../../vehicle/car.ts';

export const CAR: CarRecord = {
  id: 'ford-focus-rs-mk3',
  name: 'Ford Focus RS (Mk3)',
  years: '2016-2018',
  engine: 'i4/focus-rs-mk3-ecoboost-23',
  // Its box is a page of the gearbox section, but like every four-wheel-drive car's it stays out of here: the overview
  // and the car builder read this field and know one driven axle only.
  gearbox: null,
  suspension: null,
  mount: { axis: 'transverse', front: 'right', position: 'front' },
  massKg: 1599,
  massBasis: 'eu',
  drive: 'awd',
  body: { frontShare: 0.59, cgHeightM: 0.55, cgKnown: { method: 'ssf', factor: 1.4, ratedCar: 'Ford Focus RS 2017' }, wheelbaseM: 2.647, trackFrontM: 1.564, trackRearM: 1.539, inertia: null, seat: null },
  tyre: { size: '235/35 R19', id: 'street' },
  roadLoad: { a: 129.35, b: 3.4329, c: 0.45785, source: 'EPA test car list MY2017 (17tstcar-2018-05-30.xlsx): Focus RS, 2.3 L, 6MT, vehicle GDH2-2.3-F-876; the list codes its drive as front' },
  aero: null,
  dimensions: {
    lengthM: 4.39,
    widthM: 1.823,
    heightM: 1.472,
    frontOverhangM: 0.94,
    rearOverhangM: 0.803,
    groundClearanceM: 0.12,
    shape: 'hatch',
    profile: { bonnetFront: [0.8, 0.74], cowl: [-0.3, 1.0], roofX: [-1.32, -2.35] },
  },
  published: { vmaxKmh: 266, vmaxLimited: false, vmaxGear: null, zeroTo100S: 4.7 },
  sources: [
    'https://web.archive.org/web/20220323235442/https://media.ford.com/content/dam/fordmedia/Europe/documents/productReleases/Focus%20RS/FocusRS_TechnicalSpecifications_EU.pdf',
    'https://media.ford.com/content/fordmedia/feu/en/news/2015/09/16/ford-reveals-all-new-focus-rs-sprints-to-100-km-h-in-4-7-seconds.html',
    'https://www.epa.gov/sites/default/files/2018-06/17tstcar-2018-05-30.xlsx',
  ],
  unverified: [
    'mount.front',
    'body.frontShare',
    'body.cgHeightM',
    'dimensions.frontOverhangM',
    'dimensions.rearOverhangM',
    'dimensions.groundClearanceM',
    'dimensions.profile',
  ],
};
