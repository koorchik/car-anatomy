// Toyota GR Yaris (2020, the European car): its four-wheel drive beyond the shared car record, the Haldex-type
// coupling of the page #/drivetrains/hang-on (build order, A2).
//
// Toyota (GB)'s launch release of 2020 (primary): GR-Four has no centre differential. The transaxle drives the front
// axle, a transfer gear and a propshaft take the drive to "a high-response coupling" ahead of the rear axle, and the
// coupling sets the split: 60:40 in Normal, 30:70 in Sport, 50:50 in Track, adjusted from there to the driver's inputs,
// "a theoretical range from 100:0 to 0:100". Torsen differentials on both axles come only with the Circuit Pack, so the
// base car's axle differentials are open. Both final drives are given for the gearbox only (3.941 and 3.350, the
// record's secondFinalDrive); Toyota says the front and rear axles have "slightly different gear ratios" without the
// figures. A coupling passes more than half of the torque rearwards only while its front side runs faster, so the rear axle
// is geared to lag it (`overspeed`). By how much Motor-Fan had from the car's engineers: the difference of the two reductions is "a
// slight one, under 1 %", found by feel among 4.5, 3.5, 2.5, 1.5 and 0.5 % (motor-fan.jp/article/1530650, read December
// 2026). Of those tried only 0.5 % is under 1 %, so the model takes it; the exact figure is not in print. The ratio of the
// rear final drive itself stays the front's here; the overspeed is counted from it.
//
// The coupling is the core's Haldex-type one (control/coupling.ts) pre-clamping from the throttle ('predictive'),
// the way GR-Four sends torque rearward before the front slips. Its capacity, 1300 N·m at the gearbox output (about
// first gear's full torque, so that the rear may take it all, as the 0:100 claim needs), and its lag of 0.1 s are our
// estimates: no figure of the coupling is published. The dynamics are estimates as for the other cars: a 240 mm
// clutch, the short front shaft inside the transaxle, a two-piece 63.5 × 1.6 mm propshaft with a centre bearing,
// 25 mm halfshafts, an 18″ wheel with its tyre, hub and disc 0.9 kg·m².

import type { AwdCar } from '../../drivetrain/awd-car.ts';

export const TOYOTA_GR_YARIS: AwdCar = {
  car: 'toyota-gr-yaris',
  gearbox: 'toyota-gr-yaris-6mt',
  transfer: null,
  centre: { device: { kind: 'coupling', maxNm: 1300, lagS: 0.1, control: 'predictive' }, frontShare: 1, lock: false, overspeed: 0.005 },
  front: {
    finalDrive: { ratio: 3.941, teeth: [17, 67], kind: 'helical' },
    differential: { kind: 'open' },
    shaft: { tubeOuterMm: 32, tubeWallMm: 6, couplingNmPerRad: null, ujoints: 0, centreBearing: false, lengthM: 0.3 },
    halfshaft: { diameterMm: 25, lengthM: 0.55 },
  },
  rear: {
    finalDrive: { ratio: 3.941, teeth: null, kind: 'hypoid' },
    differential: { kind: 'open' },
    shaft: { tubeOuterMm: 63.5, tubeWallMm: 1.6, couplingNmPerRad: null, ujoints: 3, centreBearing: true, lengthM: 1.9 },
    halfshaft: { diameterMm: 25, lengthM: 0.5 },
  },
  clutch: { outerMm: 240, innerMm: 160, clampN: null },
  wheelInertia: 0.9,
  driveline: {
    diffOutputs: { front: [0, 0.15, 0.3], rear: [-2.558, 0.15, 0.31] },
    propshaft: {
      points: [
        [-0.3, 0, 0.3],
        [-1.4, 0, 0.27],
        [-2.3, 0, 0.31],
      ],
    },
  },
  sources: ['https://media.toyota.co.uk/?p=11533', 'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240704-GR-Yaris-Tech-Specs.pdf', 'https://motor-fan.jp/article/1530650/'],
  unverified: [
    'centre.device.maxNm',
    'centre.device.lagS',
    'centre.overspeed',
    'rear.finalDrive',
    'front.finalDrive.teeth',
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
