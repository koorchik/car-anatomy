// BMW M3 E30 (European car without a catalytic converter): its drivetrain beyond the shared car record.
//
// Final drive 3.25 and the ZF plate limited-slip differential with a 25 % locking value: Wikipedia, auto motor und
// sport's test and m3-klassik.de (secondary). BMW's parts catalogue (ETK, as bmwfans.info mirrors it, read at stage
// K6b) confirms both for the European M3 S14: "Exch. final drive with differential, I=39:12=3,25", type 188, and the
// limited-slip unit "25%". So the teeth are 12 on the pinion and 39 on the crown wheel; that BMW rear axles are hypoid
// is not in the catalogue. The coast locking value is taken equal to the drive one, and the driveline points are
// estimates until the car's packaging (engine position and the gearbox length) is filled in: wheelbase 2562 mm
// (Wikipedia), the differential's outputs on the rear axle line about 0.16 m off the centre line at wheel-centre
// height, the gearbox output flange behind a 0.55 m engine and a 0.65 m gearbox, one centre bearing.
//
// The propshaft's make-up is the catalogue's (group 26, "Drive shaft, univ. joint/center mounting"): a rubber flex
// disc at the gearbox output (LK = 96 mm, six M12 bolts), the front tube with a slip spline and a centre bearing (a
// 30 × 55 mm ball bearing in a rubber mount), a universal joint behind the bearing, the rear tube and a second
// universal joint whose flange bolts to the pinion with four M10 bolts; the whole shaft 8.5 kg up to 09/1987. The
// halfshafts ("output shaft", 6.3 kg each) have a constant-velocity joint at each end. The sizes are estimates until
// a workshop manual gives them: a 228 mm dry disc (the default of elements.ts); the tubes as one steel tube of
// 70 × 1.6 mm, the flex disc at 5 kN·m/rad (research §3.2: "much softer than the tube, a few kN·m/rad");
// halfshafts as 24 mm steel between joint centres 0.47 m apart (from the differential output 0.16 m off the centre
// line to an outer joint 0.08 m inboard of the wheel centre at half the 1424 mm track); a 16″ wheel with its tyre,
// hub and disc 0.9 kg·m² (gearbox plan).

import type { DriveCar } from '../../drivetrain/drive-car.ts';

export const BMW_M3_E30: DriveCar = {
  car: 'bmw-m3-e30',
  gearbox: 'manual-rwd',
  finalDrive: { ratio: 3.25, teeth: [12, 39], kind: 'hypoid' },
  differential: { kind: 'plate', lockDrive: 0.25, lockCoast: 0.25 },
  driveline: {
    diffOutputs: { rear: [-2.562, 0.16, 0.3] },
    propshaft: {
      points: [
        [-1.05, 0, 0.33],
        [-1.75, 0, 0.3],
        [-2.36, 0, 0.3],
      ],
    },
  },
  dynamics: {
    clutch: { outerMm: 228, innerMm: 152, clampN: null },
    propshaft: { tubeOuterMm: 70, tubeWallMm: 1.6, couplingNmPerRad: 5000, ujoints: 2, centreBearing: true },
    halfshaft: { diameterMm: 24, lengthM: 0.47 },
    wheelInertia: 0.9,
  },
  sources: [
    'https://en.wikipedia.org/wiki/BMW_M3_(E30)',
    'https://www.auto-motor-und-sport.de/test/bmw-m3-e30/technische-daten/',
    'http://www.m3-klassik.de/m3_daten.htm',
    'https://bmwfans.info/parts-catalog/E30-2-doors/Europe/M3-S14/L-M/browse/rear_axle/rear_axle_drive',
    'https://bmwfans.info/parts-catalog/E30-2-doors/Europe/M3-S14/L-M/browse/rear_axle/differential_limited_slip_diff_unit',
    'https://bmwfans.info/parts-catalog/E30-2-doors/Europe/M3-S14/L-M/browse/drive_shaft/drive_shaft_univ_joint_center_mounting',
    'https://bmwfans.info/parts-catalog/E30-2-doors/Europe/M3-S14/L-M/browse/rear_axle/output_shaft',
  ],
  unverified: [
    'finalDrive.kind',
    'differential.lockCoast',
    'differential.preloadNm',
    'driveline.diffOutputs',
    'driveline.propshaft',
    'dynamics.clutch',
    'dynamics.propshaft',
    'dynamics.halfshaft',
    'dynamics.wheelInertia',
  ],
};
