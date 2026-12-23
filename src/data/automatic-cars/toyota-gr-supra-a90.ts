// The GR Supra 3.0's drivetrain beyond its shared record: the ZF 8HP51 of the automatic page
// (src/data/gearboxes/automatic.ts) behind its torque converter, the final drive and the axle.
//
// Published: the final drive 3.150 (Toyota GB's technical specifications of 2024, the same figure as the EPA test car
// list's axle ratio 3.15 for the 8-speed automatic). Ours: the rest. The 3.0's differential is active: Toyota GB's
// press pack has it adjust "from zero to full, 100 per cent lock" both on the drive and on the overrun. How the
// controller sets it is not published, so a plate differential with a fixed 25 % locking value stands in for it. The
// driveline points follow the 2470 mm wheelbase with the engine set back behind the front axle: the gearbox output
// flange 1.25 m behind the front axle, one centre bearing, the differential's outputs on the rear axle line about 0.17
// m off the centre line. The propshaft is a steel tube of 75 × 1.8 mm with a rubber coupling at the gearbox output;
// the halfshafts 26 mm steel over 0.55 m; a 19-inch wheel with its tyre, hub and disc 1.2 kg·m² (as the converter lab
// had it).

import type { AutomaticCar } from '../../drivetrain/automatic-car.ts';

export const TOYOTA_GR_SUPRA_A90: AutomaticCar = {
  car: 'toyota-gr-supra-a90',
  gearbox: 'automatic',
  finalDrive: { ratio: 3.15, teeth: null, kind: 'hypoid' },
  differential: { kind: 'plate', lockDrive: 0.25, lockCoast: 0.25 },
  driveline: {
    diffOutputs: { rear: [-2.47, 0.17, 0.3] },
    propshaft: {
      points: [
        [-1.25, 0, 0.32],
        [-1.85, 0, 0.3],
        [-2.32, 0, 0.3],
      ],
    },
  },
  dynamics: {
    propshaft: { tubeOuterMm: 75, tubeWallMm: 1.8, couplingNmPerRad: 6000, ujoints: 2, centreBearing: true },
    halfshaft: { diameterMm: 26, lengthM: 0.55 },
    wheelInertia: 1.2,
  },
  sources: [
    'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240429-GR-Supra-Press-Pack.pdf',
    'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240429-GR-Supra-Tech-Specs.pdf',
    'https://www.epa.gov/system/files/documents/2024-05/23-testcar-2024-05-17_0.xlsx',
  ],
  unverified: ['finalDrive.kind', 'differential', 'driveline.diffOutputs', 'driveline.propshaft', 'dynamics.propshaft', 'dynamics.halfshaft', 'dynamics.wheelInertia'],
};
