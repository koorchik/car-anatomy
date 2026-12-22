// Toyota Land Cruiser 100 with the 1HD-FTE and the H151F manual (Europe, HDJ100R-GNMEZW): its four-wheel drive beyond
// the shared car record, the low range of the build order's A1.
//
// Toyota's New Car Features NCF147E, Appendix: Major Technical Specifications (primary): transfer case H4/L4 1.000 /
// 2.488, differentials 3.909 front and rear, a dry single-plate diaphragm clutch. What the appendix does not say is the
// centre device: permanent four-wheel drive with a centre differential the driver locks, as the build order states,
// is taken as bevel gears 50:50 with a dog lock; secondary sources name a Torsen centre for some versions, which waits
// for the drivetrain chapter of the same document. Both axle differentials are open (a rear lock was an option in some
// markets, unchecked); the final drives' teeth are not published.
//
// The dynamics are estimates until a workshop manual gives the sizes: a 300 mm clutch; a front propshaft of 50 × 2 mm
// over 1.0 m and a rear one of 76 × 2 mm over 1.6 m, both with universal joints; 30 mm front halfshafts of the
// independent front suspension and 34 mm rear axle shafts of the solid axle; a 16″ wheel with its 275/70 tyre, hub and
// disc 2.2 kg·m². The rear axle's shafts reach from the differential's side gears 0.15 m off the centre line.

import type { AwdCar } from '../../drivetrain/awd-car.ts';

export const TOYOTA_LAND_CRUISER_100: AwdCar = {
  car: 'toyota-land-cruiser-100',
  gearbox: 'toyota-h151f',
  transfer: { high: 1.0, low: 2.488 },
  centre: { device: { kind: 'open' }, frontShare: 0.5, lock: true },
  front: {
    finalDrive: { ratio: 3.909, teeth: null, kind: 'hypoid' },
    differential: { kind: 'open' },
    shaft: { tubeOuterMm: 50, tubeWallMm: 2, couplingNmPerRad: null, ujoints: 2, centreBearing: false, lengthM: 1.0 },
    halfshaft: { diameterMm: 30, lengthM: 0.6 },
  },
  rear: {
    finalDrive: { ratio: 3.909, teeth: null, kind: 'hypoid' },
    differential: { kind: 'open' },
    shaft: { tubeOuterMm: 76, tubeWallMm: 2, couplingNmPerRad: null, ujoints: 2, centreBearing: false, lengthM: 1.6 },
    halfshaft: { diameterMm: 34, lengthM: 0.66 },
  },
  clutch: { outerMm: 300, innerMm: 195, clampN: null },
  wheelInertia: 2.2,
  driveline: {
    diffOutputs: { front: [0, 0.15, 0.38], rear: [-2.85, 0.15, 0.38] },
    propshaft: {
      points: [
        // The pinion's flange stands ahead of the axle by the length of the housing's nose, as on the other cars.
        [-1.05, 0, 0.45],
        [-2.6, 0, 0.4],
      ],
    },
  },
  sources: ['https://lc100e.github.io/pdf/ncf/ncf147e/m_ap_0306.pdf'],
  unverified: [
    'centre.device',
    'centre.lock',
    'front.differential',
    'rear.differential',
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
