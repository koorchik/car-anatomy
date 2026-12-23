// BMW M3 (E46): its drivetrain beyond the shared car record (stage K17b), the same for the manual and the SMG II car.
//
// Final drive 3.62: the makers of rebuilt M3 differentials give the factory ratio as 3.62, and so does every ratio
// guide we found; Motorsport Australia's recognition document 3-18-007 of the car has 3.62 too. BMW's technical
// training for the car (ST041, the technical data table) prints 3.64; no whole pair of teeth near 3.62 was confirmed,
// so the teeth stay unknown and the article names both figures.
// The differential is BMW M's "variable M differential lock": a shear pump on the crown wheel side presses the plates
// harder the faster the wheels turn against each other (ST041, running gear), so it is taken as a viscous coupling
// between the side gears, whose coefficient is an estimate; the crown wheel is 210 mm across (ST041). SMG II works a
// dry single-plate SAC clutch (ST041, the SMG II chapter); its size is not given.
//
// The driveline points and the dynamics are estimates, as the E30's: the differential's outputs on the rear axle line
// about 0.17 m off the centre line, a two-piece propshaft from behind a 0.75 m straight six and a 0.7 m gearbox with
// a rubber coupling and a centre bearing, a 240 mm disc, halfshafts as 26 mm steel between joint centres 0.5 m apart,
// an 18″ wheel with its tyre, hub and disc 1.1 kg·m².

import type { DriveCar } from '../../drivetrain/drive-car.ts';

export const BMW_M3_E46: DriveCar = {
  car: 'bmw-m3-e46',
  gearbox: 'manual-rwd/bmw-m3-e46',
  finalDrive: { ratio: 3.62, teeth: null, kind: 'hypoid' },
  differential: { kind: 'viscous', nmPerRadS: 20 },
  driveline: {
    diffOutputs: { rear: [-2.731, 0.17, 0.32] },
    propshaft: {
      points: [
        [-1.3, 0, 0.34],
        [-2.0, 0, 0.31],
        [-2.53, 0, 0.31],
      ],
    },
  },
  dynamics: {
    clutch: { outerMm: 240, innerMm: 160, clampN: null },
    propshaft: { tubeOuterMm: 75, tubeWallMm: 1.8, couplingNmPerRad: 6000, ujoints: 2, centreBearing: true },
    halfshaft: { diameterMm: 26, lengthM: 0.5 },
    wheelInertia: 1.1,
  },
  sources: [
    'https://archive.org/download/BMWTechnicalTrainingDocuments/ST041%20M3%20Complete%20Vehicle/1%20M3%20Complete%20Vehicle.pdf',
    'https://archive.org/download/BMWTechnicalTrainingDocuments/ST041%20M3%20Complete%20Vehicle/4%20RunningGear.pdf',
    'https://archive.org/download/BMWTechnicalTrainingDocuments/ST041%20M3%20Complete%20Vehicle/5%20SMG.pdf',
    'https://motorsport.org.au/wpblob0fe832abcb/wp-content/uploads/docs/default-source/sporting-technical/group-3e/3-18-007-bmw-e46-m3.pdf',
    'https://www.bimmerworld.com/Driveline-Shifter/E46-M3-Stock-Rebuild-Differential.html',
  ],
  unverified: [
    'finalDrive.kind',
    'differential.nmPerRadS',
    'driveline.diffOutputs',
    'driveline.propshaft',
    'dynamics.clutch',
    'dynamics.propshaft',
    'dynamics.halfshaft',
    'dynamics.wheelInertia',
  ],
};
