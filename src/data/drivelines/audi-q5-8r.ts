// The four-wheel drive of the first Audi Q5 (8R), stage W3: the gearbox's hollow output shaft drives a self-locking planetary
// centre differential behind the box, a propshaft goes on to the rear axle and a side shaft comes back beside the box to
// the front final drive in its case.
//
// Audi's press text of 2008 (read in a copy, so secondary) says it of every Q5: 40 : 60 in normal driving, up to 65 % to the
// front and up to 85 % to the rear when an axle loses grip, and the side shaft hollow and at 7.2° to the box. Audi's
// technology portal gives 60 and 80 % for the unit as of 2011 and a later page 70 and 85 %: other generations of it, so the
// record keeps the car's own text. The lock is written as what it can add to the front axle's 0.40 and take from it, 0.25 each
// way. `device` names the kind of law, a torque-sensing one; the two values stand in place of its bias ratio.
//
// Both axles are open. The brakes' own lock (EDL) that Audi builds on them has no figures, so `brake` stays null.
//
// The final drive, 4.66, is the data table's of auto motor und sport, one figure for both axles.
//
// Estimated: the way the side shaft runs, two points, 7.2° off the car's axis, between the unit behind the box and the pinion
// behind the front axle; the inner joints on the wheels' line (the crown wheel stands behind the axle in the drawing); the
// propshaft, whose first point is the unit's middle, 14 cm behind the back wall of the reconstructed gearbox; every
// shaft's size; one wheel with its 235/65 R17 tyre of 1.4 kg·m².

import type { Driveline } from '../../drivetrain/driveline-record.ts';

export const AUDI_Q5_8R: Driveline = {
  car: 'audi-q5-8r',
  power: { gearbox: 'audi-0b5' },
  driven: 'both',
  transfer: null,
  link: { kind: 'centre', centre: { device: { kind: 'torsen' }, frontShare: 0.4, lock: false, lockToFront: 0.25, lockToRear: 0.25 } },
  front: {
    finalDrive: { ratio: 4.66, teeth: null, kind: 'spiral-bevel' },
    device: { kind: 'open' },
    shaft: { tubeOuterMm: 36, tubeWallMm: 6, couplingNmPerRad: null, ujoints: 0, centreBearing: false, lengthM: 0.42 },
    halfshaft: { diameterMm: 27, lengthM: 0.55 },
    hubRatio: null,
  },
  rear: {
    finalDrive: { ratio: 4.66, teeth: null, kind: 'hypoid' },
    device: { kind: 'open' },
    shaft: { tubeOuterMm: 70, tubeWallMm: 2, couplingNmPerRad: null, ujoints: 2, centreBearing: true, lengthM: 1.93 },
    halfshaft: { diameterMm: 27, lengthM: 0.55 },
    hubRatio: null,
  },
  brake: null,
  clutch: null,
  wheelInertia: 1.4,
  driveline: {
    diffOutputs: { front: [0, 0.13, 0.335], rear: [-2.807, 0.17, 0.335] },
    propshaft: {
      points: [
        [-0.64, 0, 0.335],
        [-1.6, 0, 0.305],
        [-2.567, 0, 0.335],
      ],
    },
    frontShaft: {
      points: [
        [-0.54, 0.17, 0.325],
        [-0.12, 0.118, 0.335],
      ],
    },
  },
  sources: [
    'https://www.audiblog.nl/2008/07/q5-in-detail',
    'https://www.auto-motor-und-sport.de/test/audi-q5-2-0-tfsi-quattro/technische-daten/',
    'https://www.audi-technology-portal.de/en/download?file=670',
  ],
  unverified: [
    'link.centre.frontShare',
    'link.centre.lockToFront',
    'link.centre.lockToRear',
    'front.finalDrive',
    'front.shaft',
    'front.halfshaft',
    'rear.finalDrive',
    'rear.shaft',
    'rear.halfshaft',
    'wheelInertia',
    'driveline.diffOutputs',
    'driveline.propshaft',
    'driveline.frontShaft',
  ],
};
