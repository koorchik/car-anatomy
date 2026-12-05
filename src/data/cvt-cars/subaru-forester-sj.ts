// The Forester SJ 2.5i's drivetrain beyond its shared record: the Lineartronic TR580 (src/data/gearboxes/cvt.ts), the
// final drive and the all-wheel drive.
//
// Published: the final drive 3.70 and Active All-Wheel Drive with an electronically managed transfer clutch on the CVT
// cars (Subaru of America's 2014 Forester specifications).
// Ours: the converter's stall speed, the road speed from which it locks, the open differentials, the propshaft to the
// rear axle and its length, halfshafts of 24 mm steel over 0.6 m, and a 17″ wheel with its tyre, hub and disc of
// 1.0 kg·m². The transfer clutch is taken as locked (src/drivetrain/cvt-car.ts).

import type { CvtCar } from '../../drivetrain/cvt-car.ts';

export const SUBARU_FORESTER_SJ: CvtCar = {
  car: 'subaru-forester-sj',
  gearbox: 'cvt',
  finalDrive: { ratio: 3.7, teeth: null, kind: 'hypoid' },
  differential: { kind: 'open' },
  rear: {
    differential: { kind: 'open' },
    propshaft: { tubeOuterMm: 63.5, tubeWallMm: 1.6, couplingNmPerRad: null, ujoints: 3, centreBearing: true },
    propshaftLengthM: 1.6,
  },
  stallRpm: 2400,
  lockupKmh: 18,
  halfshaft: { diameterMm: 24, lengthM: 0.6 },
  wheelInertia: 1.0,
  sources: ['https://media.subaru.com/download.do?id=394'],
  unverified: ['differential', 'rear', 'stallRpm', 'lockupKmh', 'halfshaft', 'wheelInertia'],
};
