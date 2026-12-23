// Toyota Land Cruiser 100 with the 1HD-FTE and the H151F manual (Europe, HDJ100R-GNMEZW): its four-wheel drive beyond
// the shared car record, the low range of the build order's A1.
//
// Toyota's New Car Features NCF147E, Appendix: Major Technical Specifications (primary): transfer case H4/L4 1.000 /
// 2.488, differentials 3.909 front and rear, a dry single-plate diaphragm clutch; page CH-151 gives its
// facings, 300 × 190 mm, and its installed load, 8336 N, for the 1HD-FTE. The transfer chapter of the same
// document (page CH-170, primary) names the centre device: the HF2A full-time transfer has a "straight bevel gear with
// diff. lock mechanism". Straight bevel gears share the torque 50:50 [derived], and the lock is taken as a dog clutch.
// Secondary sources name a Torsen centre for some V8 automatics; this document has none. The front
// differential is open: page CH-171 marks every lock and limited slip it lists and has none for the independent front
// suspension; the rear one is taken as open (the same page lists a lock and a limited slip there, unchecked for this car); the final drives' teeth are not published.
//
// The dynamics are estimates until a workshop manual gives the sizes: a front propshaft of 50 × 2 mm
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
  clutch: { outerMm: 300, innerMm: 190, clampN: 8336 },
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
  sources: [
    'https://lc100e.github.io/pdf/ncf/ncf147e/m_ap_0306.pdf',
    'https://lc100e.github.io/pdf/ncf/ncf147e/m_ch_0151.pdf',
    'https://lc100e.github.io/pdf/ncf/ncf147e/m_ch_0170.pdf',
    'https://lc100e.github.io/pdf/ncf/ncf147e/m_ch_0171.pdf',
  ],
  unverified: [
    'rear.differential',
    'front.shaft',
    'rear.shaft',
    'front.halfshaft',
    'rear.halfshaft',
    'wheelInertia',
    'driveline.diffOutputs',
    'driveline.propshaft',
  ],
};
