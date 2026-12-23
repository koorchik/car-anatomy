// BMW M3 E30 (European car without a catalytic converter): its drivetrain beyond the shared car record.
//
// Final drive 3.25, 39 : 12, hypoid, with a plate limited-slip differential, and a 228 mm clutch disc under a diaphragm
// spring: BMW Motorsport's FISA homologation forms A-5327 (art. 605) and N-5327 (art. 602) of the M3 (primary). They
// give no locking value, inner diameter or clamp force. BMW's parts catalogue (ETK, as bmwfans.info mirrors it, read at stage
// K6b) confirms both for the European M3 S14: "Exch. final drive with differential, I=39:12=3,25", type 188, and the
// limited-slip unit "25%". The coast locking value is taken equal to the drive one. The differential's outputs sit on
// the rear axle line (wheelbase 2562 mm, Wikipedia) about 0.16 m off the centre line at wheel-centre height, an
// estimate. Since stage C8a the propshaft starts where the overview's car puts the gearbox's output flange (the
// engine at the record's crankFront, the Getrag 265 model bolted to it: 0.976 m behind the front axle, 0.38 m up),
// runs on the gearbox's axis to the centre bearing (0.44 m behind the flange, an estimate) and ends at the pinion
// flange 0.2 m ahead of the axle at wheel-centre height (an estimate); tests/car-assembly.test.ts holds these points
// to the drawn ones. With the pinion parallel to the gearbox output, both joints bend about 5.6°: the crank stands
// 8 cm above the pinion and the model's engine is not tilted (a real installation usually tilts the engine and the
// axle a few degrees to keep the angles smaller; BMW publishes neither). The bearing sits that far forward because a
// longer rear tube is what keeps the angles to a few degrees.
//
// The propshaft's make-up is the catalogue's (group 26, "Drive shaft, univ. joint/center mounting"): a rubber flex
// disc at the gearbox output (LK = 96 mm, six M12 bolts), the front tube with a slip spline and a centre bearing (a
// 30 × 55 mm ball bearing in a rubber mount), a universal joint behind the bearing, the rear tube and a second
// universal joint whose flange bolts to the pinion with four M10 bolts; the whole shaft 8.5 kg up to 09/1987. The
// halfshafts ("output shaft", 6.3 kg each) have a constant-velocity joint at each end. The sizes are estimates until
// a workshop manual gives them: the disc's inner diameter, two thirds of the outer; the tubes as one steel tube of
// 70 × 1.6 mm, the flex disc at 5 kN·m/rad (research §3.2: "much softer than the tube, a few kN·m/rad");
// halfshafts as 24 mm steel between joint centres 0.47 m apart (from the differential output 0.16 m off the centre
// line to an outer joint 0.08 m inboard of the wheel centre at half the 1424 mm track); a 15″ wheel with its tyre,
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
        [-0.976, 0, 0.38],
        [-1.42, 0, 0.38],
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
    'https://historicdb.fia.com/sites/default/files/car_attachment/1662735601/homologation_form_number_5327_group_a.pdf',
    'https://historicdb.fia.com/sites/default/files/car_attachment/1601058002/homologation_form_number_5327_group_n.pdf',
    'https://en.wikipedia.org/wiki/BMW_M3_(E30)',
    'https://www.auto-motor-und-sport.de/test/bmw-m3-e30/technische-daten/',
    'http://www.m3-klassik.de/m3_daten.htm',
    'https://bmwfans.info/parts-catalog/E30-2-doors/Europe/M3-S14/L-M/browse/rear_axle/rear_axle_drive',
    'https://bmwfans.info/parts-catalog/E30-2-doors/Europe/M3-S14/L-M/browse/rear_axle/differential_limited_slip_diff_unit',
    'https://bmwfans.info/parts-catalog/E30-2-doors/Europe/M3-S14/L-M/browse/drive_shaft/drive_shaft_univ_joint_center_mounting',
    'https://bmwfans.info/parts-catalog/E30-2-doors/Europe/M3-S14/L-M/browse/rear_axle/output_shaft',
  ],
  unverified: [
    'differential.lockCoast',
    'differential.preloadNm',
    'driveline.diffOutputs',
    'driveline.propshaft',
    'dynamics.clutch.innerMm',
    'dynamics.propshaft',
    'dynamics.halfshaft',
    'dynamics.wheelInertia',
  ],
};
