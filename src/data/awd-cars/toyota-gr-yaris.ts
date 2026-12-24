// Toyota GR Yaris (2020, the European car): its four-wheel drive beyond the shared car record, the Haldex-type
// coupling of the page #/drivetrains/hang-on (build order, A2).
//
// Toyota (GB)'s launch release of 2020 (primary): GR-Four has no centre differential. The transaxle drives the front
// axle, a transfer gear and a propshaft take the drive to "a high-response coupling" ahead of the rear axle, and the
// coupling sets the split: 60:40 in Normal, 30:70 in Sport, 50:50 in Track, adjusted from there to the driver's inputs,
// "a theoretical range from 100:0 to 0:100". Torsen differentials on both axles come only with the Circuit Pack, so the
// base car's axle differentials are open. Toyota's Japanese sheet of September 2020
// (primary, a copy at Auto Prove) gives the reductions: in front 3.941 for first to fourth and 3.350 for fifth, sixth and
// reverse (the gearbox record's secondFinalDrive), at the rear 2.277. The two belong together through the transfer: since
// 2.277 serves both front pairs, it must take its drive after them, from the front differential's housing, and speed the
// propshaft up by about as much, so that the rear pair brings the axle back to the front one's speed. In this record the propshaft leaves at the front
// pinion's speed, so the core takes the rear reduction as the equivalent 3.941: the wheels feel the same, the drawn propshaft turns
// 3.941/2.277 = 1.73 times too fast. `pairs` splits it for the visitor into Toyota's 2.277 and what is left for the
// transfer, 1.731 from the front pinion, whose own ratio Toyota does not publish.
//
// A coupling passes more than half of the torque rearwards only while its front side runs faster, so the rear axle is
// geared to run ahead of the front one: by 0.7 %, "about one tooth of a gear", say the car's developers (Car Watch, October
// 2025, on the present car; Toyota's three ratios are the same on both). Motor-Fan has "under 1 %" for the first car from
// an engineer. `overspeed` counts it from the equivalent ratio.
//
// The coupling is the core's Haldex-type one (control/coupling.ts) pre-clamping from the throttle ('predictive'),
// the way GR-Four sends torque rearward before the front slips. Its capacity, 1300 N·m at the gearbox output (about
// first gear's full torque, so that the rear may take it all, as the 0:100 claim needs), and its lag of 0.1 s are our
// estimates: no figure of the coupling is published. The dynamics are estimates as for the other cars: a 240 mm
// clutch, the short front shaft inside the transaxle, a two-piece 63.5 × 1.6 mm propshaft with a centre bearing,
// 25 mm halfshafts, an 18″ wheel with its tyre, hub and disc 0.9 kg·m².

import { defineAwdCar } from '../../drivetrain/define-record.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/awd-cars.ts';

export const TOYOTA_GR_YARIS = defineAwdCar({
  car: 'toyota-gr-yaris',
  gearbox: 'toyota-gr-yaris-6mt',
  transfer: null,
  centre: { device: { kind: 'coupling', maxNm: 1300, lagS: 0.1, control: 'predictive' }, frontShare: 1, lock: false, overspeed: 0.007 },
  front: {
    finalDrive: { ratio: 3.941, teeth: [17, 67], kind: 'helical' },
    differential: { kind: 'open' },
    shaft: { tubeOuterMm: 32, tubeWallMm: 6, couplingNmPerRad: null, ujoints: 0, centreBearing: false, lengthM: 0.3 },
    halfshaft: { diameterMm: 25, lengthM: 0.55 },
  },
  rear: {
    finalDrive: { ratio: 3.941, teeth: null, kind: 'hypoid', pairs: { transfer: 1.731, own: 2.277 } },
    differential: { kind: 'open' },
    shaft: { tubeOuterMm: 63.5, tubeWallMm: 1.6, couplingNmPerRad: null, ujoints: 3, centreBearing: true, lengthM: 1.9 },
    halfshaft: { diameterMm: 25, lengthM: 0.5 },
  },
  clutch: { outerMm: 240, innerMm: 160, clampN: null },
  wheelInertia: 0.9,
  driveline: {
    diffOutputs: { front: [0, 0.15, 0.3], rear: [-2.56, 0.15, 0.31] },
    propshaft: {
      points: [
        [-0.3, 0, 0.3],
        [-1.4, 0, 0.27],
        [-2.3, 0, 0.31],
      ],
    },
  },
  ...statedOf(STATED, 'toyota-gr-yaris'),
});
