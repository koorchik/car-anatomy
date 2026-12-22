// LuAZ-969M: the part-time four-wheel drive (drivetrains plan, stage V4b). The gearbox behind the engine carries the
// front final drive in its own case and drives the front axle always; a lever ties the rear axle to the same shaft, with
// no differential between the two, and another lever locks the rear differential. Each wheel has a pair of spur gears in
// its hub, 1.294, which lifts the axles and the case over the ground and takes that much torque off the halfshafts.
//
// The final drives (spiral bevel, 4.125 at both ends), the hub gears, the bevel differentials with two planets and the
// rear shaft are from the articles of the plant's chief designer, L. Perel (1975 on the 969A, 1978 on the 969M; how the
// site cites them: docs/research/drivetrains.md, 7.5). Ukrainian Wikipedia describes the same layout: the rear drive by a
// torsion shaft in a tube on three bearings, one lever for the rear axle and the creeper gear, the sleeve that locks a
// side gear of the rear differential to its case. How the rear axle is joined was not published in either; the core
// takes a dog, which holds as a sleeve on splines does.
//
// In the car the creeper goes in only with the rear axle engaged. The sizes below are estimates: a 190 mm clutch
// (single dry plate with six springs), a solid rear shaft of 20 mm over 1.1 m, which is soft because it is a torsion
// shaft; halfshafts of 22 mm; a 13″ wheel with its drum and hub gear 0.8 kg·m². The side gears stand 0.12 m off the
// centre line and, above the wheel centres by the hub gears' centre distance, 0.37 m over the road: the lowest point
// of the car, 280 mm up, is then under the case.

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
  clutch: { outerMm: 190, innerMm: 130, clampN: null },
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
  sources: ['https://uk.wikipedia.org/wiki/%D0%9B%D1%83%D0%90%D0%97-969%D0%9C', 'https://uk.wikipedia.org/wiki/%D0%9B%D1%83%D0%90%D0%97-969'],
  unverified: [
    'link.kind',
    'link.engaged',
    'front.finalDrive.teeth',
    'rear.finalDrive.teeth',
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
