// The four-wheel drive of the Ford Focus RS Mk3 (stage V4d): the front axle driven directly, the rear one by two clutches
// in place of a differential (GKN's Twinster), one for each wheel.
//
// Ford's infographic of February 2015 (primary) draws it: a power transfer unit at the gearbox, a three-piece propshaft and
// a rear drive unit with two hydraulic seven-plate clutches and no differential. Up to 70 % of the torque goes to the
// rear axle and up to all of that to either wheel, worked out 100 times a second. No clutch stands between the axles: the
// unit's input always turns with the front axle, so the link is THROUGH_SHAFT.
//
// The unit runs its clutches ahead of the wheels. autorevue.at quotes Ford's engineer: the rear axle is geared 1.8 % faster
// than the front one (secondary); 2 % is a second figure in print (evo, which we could not open), and GKN's release confirms only that
// the rear wheels are driven faster. We take 1.8 %. `rear.finalDrive.ratio` is the figure that gears the axles alike, the
// 4.063 of the front, since Ford publishes neither the ratio of the transfer unit nor that of the rear unit.
//
// The front differential is open: Ford Germany's price list of December 2017 sells the mechanical limited-slip one
// only with the 'Blue & Black' edition. The brakes add their part on the inner wheel ("brake-based Torque Vectoring
// Control", Ford's releases of 2015), hence `brake.vectoring`.
//
// Estimates: the capacity of each clutch, 1500 N·m, about what one rear wheel can put down on dry asphalt with the car leaning
// on it (0.32 m of tyre on 4700 N) and so enough for all of the axle's torque on one side; the 0.06 s its control takes
// (research §6.7, secondary for this kind of unit); the clutch, 240 x 160 mm; the shafts; one 19" wheel with its tyre,
// hub and disc 1.1 kg·m²; and the points. The gearbox's differential and the rear unit are taken on the middle of the car,
// as in the GR Yaris, so both sides have equal halfshafts.

import { THROUGH_SHAFT, type Driveline } from '../../drivetrain/driveline-record.ts';

export const FORD_FOCUS_RS_MK3: Driveline = {
  car: 'ford-focus-rs-mk3',
  power: { gearbox: 'manual-transaxle/ford-focus-rs-mk3' },
  driven: 'both',
  transfer: null,
  link: THROUGH_SHAFT,
  front: {
    finalDrive: { ratio: 4.063, teeth: [16, 65], kind: 'helical' },
    device: { kind: 'open' },
    shaft: { tubeOuterMm: 32, tubeWallMm: 6, couplingNmPerRad: null, ujoints: 0, centreBearing: false, lengthM: 0.3 },
    halfshaft: { diameterMm: 26, lengthM: 0.55 },
    hubRatio: null,
  },
  rear: {
    finalDrive: { ratio: 4.063, teeth: null, kind: 'hypoid' },
    device: { kind: 'twin-clutch', overspeed: 0.018, maxNm: 1500, lagS: 0.06, maxShare: 0.7 },
    shaft: { tubeOuterMm: 63.5, tubeWallMm: 1.6, couplingNmPerRad: null, ujoints: 4, centreBearing: true, lengthM: 2.08 },
    halfshaft: { diameterMm: 26, lengthM: 0.54 },
    hubRatio: null,
  },
  brake: { edl: false, vectoring: true },
  clutch: { outerMm: 240, innerMm: 160, clampN: null },
  wheelInertia: 1.1,
  driveline: {
    diffOutputs: { front: [0, 0.15, 0.31], rear: [-2.647, 0.15, 0.315] },
    // Three pieces: the transfer unit's flange, two centre bearings, the rear unit's flange.
    propshaft: {
      points: [
        [-0.3, 0, 0.3],
        [-1.0, 0, 0.275],
        [-1.7, 0, 0.28],
        [-2.38, 0, 0.315],
      ],
    },
  },
  sources: [
    'https://www.drive.gr/sites/default/files/node-files/attachments/news/2015/03/ford_focus_rs_awd.pdf',
    'https://web.archive.org/web/20220323235442/https://media.ford.com/content/dam/fordmedia/Europe/documents/productReleases/Focus%20RS/FocusRS_TechnicalSpecifications_EU.pdf',
    'https://autorevue.at/autowelt/ford-focus-rs-allradantrieb-technik',
    'https://www.mynewsdesk.com/se/ford/pressreleases/all-new-ford-focus-rs-makes-global-auto-show-debut-pioneers-innovative-awd-and-performance-technologies-1124368',
    'https://web.archive.org/web/20220704141342/https://media.ford.com/content/dam/fordmedia/Europe/de/Produkte/PKW/Focus%20RS/Preisliste_Ford_Focus_RS_neu.pdf',
  ],
  unverified: [
    'rear.device.overspeed',
    'rear.device.maxNm',
    'rear.device.lagS',
    'front.finalDrive.teeth',
    'rear.finalDrive',
    'front.shaft',
    'rear.shaft',
    'front.halfshaft',
    'rear.halfshaft',
    'brake.edl',
    'clutch',
    'wheelInertia',
    'driveline.diffOutputs',
    'driveline.propshaft',
  ],
};
