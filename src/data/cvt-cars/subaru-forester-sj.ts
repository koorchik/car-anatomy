// The Forester SJ 2.5i's drivetrain beyond its shared record: the Lineartronic TR580 (src/data/gearboxes/cvt.ts), the
// final drive and the all-wheel drive.
//
// Published: the final drive 3.70 and Active All-Wheel Drive with an electronically managed transfer clutch on the CVT
// cars (Subaru of America's 2014 Forester specifications).
// The service manual of the 2015 car (section Drive shaft system, DS-2 to DS-4, and CVT(TR580)-3): the propshaft in two
// pieces of 675.5 and 723 mm, tubes of 63.5 and 57.5 mm, 22 mm halfshafts of 356 mm in front and 399.2 mm behind, and a
// stall speed of 2000 to 2700 rpm. The record has one tube and one halfshaft for the car: the front tube over the length of
// both pieces, and the mean of the two halfshafts.
// Ours: where in its range the stall speed is, the road speed from which the converter locks, the open differentials, the
// tube's wall, and a 17″ wheel with its tyre, hub and disc of 1.0 kg·m². The transfer clutch is taken as locked
// (src/drivetrain/cvt-car.ts).

import { defineCvtCar } from '../../drivetrain/define-record.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/cvt-cars.ts';

export const SUBARU_FORESTER_SJ = defineCvtCar({
  car: 'subaru-forester-sj',
  gearbox: 'cvt',
  finalDrive: { ratio: 3.7, teeth: null, kind: 'hypoid' },
  differential: { kind: 'open' },
  rear: {
    differential: { kind: 'open' },
    propshaft: { tubeOuterMm: 63.5, tubeWallMm: 1.6, couplingNmPerRad: null, ujoints: 3, centreBearing: true },
    propshaftLengthM: 1.3985,
  },
  stallRpm: 2400,
  lockupKmh: 18,
  halfshaft: { diameterMm: 22, lengthM: 0.3776 },
  wheelInertia: 1.0,
  ...statedOf(STATED, 'subaru-forester-sj'),
});
