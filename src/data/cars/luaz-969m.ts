// LuAZ-969M «Volynianka», the Lutsk plant's small off-roader of 1979-1992: the drivetrains section's part-time four-
// wheel drive (docs/research/drivetrains.md, 7.5). The gearbox stands ahead with the front final drive, a shaft in a
// tube takes the drive back, and the rear axle joins by a dog, so on tarmac only the front axle drives.
//
// The figures are the plant's: its owner's manual of 1989 (kerb mass 960 kg as 610 and 350 on the axles, tracks of 1335
// and 1330 mm, clearance of 280 mm, 3390 × 1610 × 1770 mm, 85 km/h) and the repair manual printed for export in 1983,
// which repeats them. Laden to 1360 kg the axles carry 690 and 670. The top speed is the laden car's, and the repair
// manual asks the same 85 km/h of a sound car with two aboard. The front overhang of 860 mm stands on the drawing in
// the book of Khomutinkin and Trigub (1989), which leaves 730 behind, the spare wheel on the tailgate included; the
// points of the profile are measured off that drawing and raised by the 40 mm the car stands higher unladen. (The
// book's table has 3370 × 1640 mm for the outside; its own drawing and both manuals have 3390 × 1610.) The height of the
// centre of mass was not published.
// The class's 0.65 m is a static stability factor of 1.02 on the narrow track, under the wider Land Cruiser's.
//
// The engine is not a catalogue engine but a design of the engine designer fitted to the published 40 hp and 74.5 N·m
// (src/data/design-engines.ts), and the road load follows from the top speed. Two axles' suspension: independent,
// trailing arms on torsion bars with a gear hub on each wheel, a layout the suspensions section does not have.

import type { CarRecord } from '../../vehicle/car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';
import { t } from '../../i18n/t.ts';
import { MEMZ_969A } from '../design-engines.ts';

export const CAR: CarRecord = {
  id: 'luaz-969m',
  name: t('ЛуАЗ-969М'),
  years: '1979-1992',
  engine: MEMZ_969A.id,
  gearbox: 'manual-transaxle/luaz-969m',
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'front' },
  massKg: 960,
  massBasis: 'kerb',
  drive: 'awd',
  body: { frontShare: 0.635, cgHeightM: CG_CLASS_M.lightOffRoader, cgKnown: { method: 'class' }, wheelbaseM: 1.8, trackFrontM: 1.335, trackRearM: 1.33, inertia: null, seat: null },
  tyre: { size: '5.90-13', id: 'classic' },
  roadLoad: null,
  aero: null,
  dimensions: {
    lengthM: 3.39,
    widthM: 1.61,
    heightM: 1.77,
    frontOverhangM: 0.86,
    rearOverhangM: 0.73,
    groundClearanceM: 0.28,
    shape: 'wagon',
    profile: { bonnetFront: [0.71, 1.01], cowl: [-0.04, 1.17], roofX: [-0.3, -2.19] },
  },
  published: { vmaxKmh: 85, vmaxLimited: false, vmaxGear: null, zeroTo100S: null },
  sources: [
    'https://ride-classic.com/library/instrukciya-luaz-969m',
    'https://ride-classic.com/library/rukovodstvo-po-remontu-luaz-969m',
    'https://ride-classic.com/sites/default/files/books/2020-09/avtomobil-luaz-969m.-ustroystvo-tekhnicheskoe-obsluzhivanie-remont.djvu',
  ],
  unverified: [
    'engine',
    'body.cgHeightM',
    'tyre.id',
  ],
};
