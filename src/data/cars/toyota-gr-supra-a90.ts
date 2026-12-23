// Toyota GR Supra (A90) 3.0 with the eight-speed automatic, the automatic page's car (owner decision A2). Toyota GB's
// technical specifications of the GR Supra (2024) give the kerb weights (1495 kg without a driver for the 3.0 8AT, the
// ECE figure 1570 kg with one), the 255/35 ZR19 front and 275/35 ZR19 rear tyres, the 2470 mm wheelbase, the 1594 and
// 1589 mm tracks, the 0-62 mph time of 4.3 s and the top speed of 155 mph, "electronically limited" (250 km/h, the
// figure the limit is set at in kilometres). The road load is the EPA coast-down of the US car, "Supra 3.0" with the
// 8-speed automatic and the 3.15 axle, the same final drive as Toyota GB's. The weight split is Toyota
// GB's press pack's, "ideal 50:50", and Transport Canada's 50/50. The same press pack puts the centre of mass lower than
// the GT 86's, which Toyota gives as 460 mm: a bound and not a value, so the height stays empty, and the models that fall
// back on the site's 0.52 m stand this car too high.
// The car drives on its automatic through src/data/automatic-cars/ (stage K12b); `gearbox` links it once its record has
// the driveline geometry the gearbox section's cross links check (DriveCar), as for the Prius.

import type { CarRecord } from '../../vehicle/car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';

export const CAR: CarRecord = {
  id: 'toyota-gr-supra-a90',
  name: 'Toyota GR Supra',
  years: '2019-',
  engine: 'i6/toyota-supra-b58',
  gearbox: null,
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'front' },
  massKg: 1495,
  massBasis: 'kerb',
  drive: 'rwd',
  body: { frontShare: 0.5, cgHeightM: CG_CLASS_M.sports, cgKnown: { method: 'class' }, wheelbaseM: 2.47, trackFrontM: 1.594, trackRearM: 1.589, inertia: null, seat: null },
  tyre: { size: '255/35 ZR19', sizeRear: '275/35 ZR19', id: 'street' },
  roadLoad: { a: 205.508, b: 0, c: 0.44316, source: 'EPA test car list MY2023 (23-testcar-2024-05-17_0.xlsx): Supra 3.0, 8-speed automatic, axle 3.15, vehicle W047372' },
  aero: null,
  published: { vmaxKmh: 250, vmaxLimited: true, vmaxGear: null, zeroTo100S: 4.3 },
  sources: [
    'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240429-GR-Supra-Tech-Specs.pdf',
    'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240429-GR-Supra-Press-Pack.pdf',
    'https://www.epa.gov/system/files/documents/2024-05/23-testcar-2024-05-17_0.xlsx',
  ],
  unverified: ['body.cgHeightM'],
};
