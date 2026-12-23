// Subaru WRX STI (VA, the 2015 US car whose EPA row gives the road load): its four-wheel drive beyond the shared car
// record.
//
// Subaru of America's 2015 press kit (primary): a planetary centre differential with a nominal 41:59 split, a
// mechanical limited-slip centre differential and an electronically controlled one (the DCCD) whose manual mode has
// six locking levels "up to 50:50 maximum"; a helical limited-slip front differential and a Torsen rear one. Neither
// bias ratio, the DCCD clutch's capacity nor the mechanical lock's value is published, so the centre is the gears with
// the driver's top level as a lock, the helical and the Torsen take the site's estimated bias ratio
// (HELICAL_TBR_ESTIMATE), and the DCCD's levels in between, whose clutch is estimated, are kept out of the record, in
// src/data/centre-levels.ts. Both final drives 3.90: the EPA test car list's axle ratio of the 2015 car (primary) and
// Wikipedia's list of Subaru transmissions (secondary, the front one); their teeth are not published.
//
// The dynamics are estimates until a workshop manual gives the sizes: a 240 mm dry clutch; the front drive pinion
// shaft inside the gearbox as a 32 × 6 mm tube 0.35 m long; a two-piece 63.5 × 1.6 mm propshaft with a centre bearing
// and three joints; 26 mm halfshafts; an 18″ wheel with its tyre, hub and disc 1.0 kg·m². The rear inner joints sit
// about 0.16 m off the centre line at wheel-centre height. Since the overview builds the car (stage C8b) the front ones
// are where the TY856's layout puts its differential's stubs in the car (transaxleDiffOutput), and the propshaft starts
// at the centre differential, which stands right behind the gearbox's case as the overview draws it; both points are
// still estimates, since they rest on the estimated crank position. The propshaft's length (1.81 m) is that of its
// points, and the front halfshafts (0.60 m) reach the moved joints with the same 45 mm to the wheel centre as before.

import type { AwdCar } from '../../drivetrain/awd-car.ts';

export const SUBARU_WRX_STI_VA: AwdCar = {
  car: 'subaru-wrx-sti-va',
  gearbox: 'subaru-ty856',
  transfer: null,
  centre: { device: { kind: 'open' }, frontShare: 0.41, lock: true },
  front: {
    finalDrive: { ratio: 3.9, teeth: null, kind: 'hypoid' },
    differential: { kind: 'helical' },
    shaft: { tubeOuterMm: 32, tubeWallMm: 6, couplingNmPerRad: null, ujoints: 0, centreBearing: false, lengthM: 0.35 },
    halfshaft: { diameterMm: 26, lengthM: 0.6 },
  },
  rear: {
    finalDrive: { ratio: 3.9, teeth: null, kind: 'hypoid' },
    differential: { kind: 'torsen' },
    shaft: { tubeOuterMm: 63.5, tubeWallMm: 1.6, couplingNmPerRad: null, ujoints: 3, centreBearing: true, lengthM: 1.81 },
    halfshaft: { diameterMm: 26, lengthM: 0.52 },
  },
  clutch: { outerMm: 240, innerMm: 160, clampN: null },
  wheelInertia: 1.0,
  driveline: {
    diffOutputs: { front: [-0.0501, 0.1217, 0.32], rear: [-2.65, 0.16, 0.32] },
    propshaft: {
      points: [
        [-0.638, 0, 0.32],
        [-1.6, 0, 0.3],
        [-2.45, 0, 0.32],
      ],
    },
  },
  sources: [
    'https://media.subaru.com/pressrelease/575/1/2015-subaru-wrx-sti',
    'https://www.epa.gov/sites/default/files/2016-07/15tstcar.csv',
    'https://en.wikipedia.org/wiki/List_of_Subaru_transmissions',
  ],
  unverified: [
    'front.differential.tbr',
    'rear.differential.tbr',
    'centre.lock',
    'front.shaft',
    'rear.shaft',
    'front.halfshaft',
    'rear.halfshaft',
    'clutch',
    'wheelInertia',
    'driveline.diffOutputs',
    'driveline.propshaft',
  ],
};
