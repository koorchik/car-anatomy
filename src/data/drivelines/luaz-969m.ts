// LuAZ-969M: the part-time four-wheel drive (drivetrains plan, stage V4b). The gearbox behind the engine carries the
// front final drive in its own case and drives the front axle always; a lever ties the rear axle to the same shaft, with
// no differential between the two, and another lever locks the rear differential. Each wheel has a pair of spur gears in
// its hub, 1.294, which lifts the axles and the case over the ground and takes that much torque off the halfshafts.
//
// The final drives (spiral bevel, 4.125 at both ends), the hub gears, the bevel differentials with two planets, the lock
// at the rear and the torsion shaft in a tube on three bearings are the plant's own figures (repair manual, 1983, p. 4;
// owner's manual, 1989, pp. 6-7). The rear axle joins by a gear that slides on splines of its hub onto a toothed ring of
// the gearbox's output shaft (repair manual, chapter IV), which is a dog clutch; the owner's manual asks for a standing
// car to move it, for the creeper only with the rear axle in, and for the rear axle out on a hard road.
//
// The clutch is the MeMZ-968's (repair manual), whose disc is 190 mm across (owner's manual of the ZAZ-968M, 1984); its
// six springs press 50.5-56.5 kgf each when compressed as fitted, 3150 N together. The inner edge of its linings, the
// shafts and the wheel are estimates: a solid rear shaft of 20 mm over 1.1 m, which is soft because it is a torsion
// shaft; halfshafts of 22 mm between 25 mm seats (all four are alike); a 13″ wheel with its drum and hub gear
// 0.8 kg·m². The side gears stand 0.12 m off the centre line and, above the wheel centres by the hub gears' centre
// distance, 0.37 m over the road: the lowest point of the car, 280 mm up, is then under the case.

import type { Driveline, DrivenAxle } from '../../drivetrain/driveline-record.ts';

const axle = (shaft: DrivenAxle['shaft'], lock: boolean): DrivenAxle => ({
  finalDrive: { ratio: 4.125, teeth: null, kind: 'spiral-bevel' },
  device: lock ? { kind: 'open', lock: true } : { kind: 'open' },
  shaft,
  halfshaft: { diameterMm: 22, lengthM: 0.45 },
  hubRatio: 1.294,
});

export const LUAZ_969M: Driveline = {
  car: 'luaz-969m',
  power: { gearbox: 'manual-transaxle/luaz-969m' },
  driven: 'both',
  transfer: null,
  link: { kind: 'dog', primary: 'front', engaged: false, freewheelHubs: false },
  // The front pinion is the gearbox's output shaft: a short stiff shaft inside the case.
  front: axle({ tubeOuterMm: 30, tubeWallMm: 15, couplingNmPerRad: null, ujoints: 0, centreBearing: false, lengthM: 0.2 }, false),
  // Splined couplings, no universal joints: both ends are fixed to the body with the tube between them.
  rear: axle({ tubeOuterMm: 20, tubeWallMm: 10, couplingNmPerRad: null, ujoints: 0, centreBearing: true, lengthM: 1.1 }, true),
  brake: null,
  clutch: { outerMm: 190, innerMm: 130, clampN: 3150 },
  wheelInertia: 0.8,
  driveline: {
    diffOutputs: { front: [0, 0.12, 0.37], rear: [-1.8, 0.12, 0.37] },
    propshaft: {
      points: [
        [-0.5, 0, 0.37],
        [-1.05, 0, 0.37],
        [-1.6, 0, 0.37],
      ],
    },
  },
  sources: [
    'https://ride-classic.com/library/rukovodstvo-po-remontu-luaz-969m',
    'https://ride-classic.com/library/instrukciya-luaz-969m',
    'https://ride-classic.com/sites/default/files/books/2020-09/3a3968m.pdf',
  ],
  unverified: [
    'front.finalDrive.teeth',
    'rear.finalDrive.teeth',
    'front.shaft',
    'rear.shaft',
    'front.halfshaft',
    'rear.halfshaft',
    'clutch.innerMm',
    'wheelInertia',
    'driveline.diffOutputs',
    'driveline.propshaft',
  ],
};
