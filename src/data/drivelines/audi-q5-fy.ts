// The four-wheel drive of the Audi Q5 45 TFSI (FY), "quattro ultra", stage W3: the front axle is driven directly, the rear one
// through a multi-plate clutch behind the gearbox, and a dog in its right halfshaft lets the propshaft and the crown wheel
// stand while the car drives on the front wheels.
//
// Audi's data sheet of the car calls the centre an electronically controlled multi-plate clutch. How it works is in Audi's
// technology portal (state of February 2016): the plates at the rear end of the gearbox, the right halfshaft cut by a dog,
// a control that looks ahead and rarely waits for a wheel to slip ('predictive'). That the Q5 has it is Audi's too. The
// front final drive's shaft inside the output shaft is what an Audi service programme says of the sister box 0CL; for this car's
// 0CJ it is our reading.
//
// The clutch is rated for 800 N·m: Audi's service programme of 2018 lists the four-wheel drive coupling 0CJ, transmission code
// VTK080, "coupling with 800 Nm coupling torque" (p. 22). It sits at the gearbox's output, where first gear brings about
// 1180 N·m at full load and second 810, so from second gear on the rear axle may take practically all of it.
// Audi says only that there is "generally sufficient time" for letting go (audi-technology-portal.de, 2/2016); the thresholds are ours.
// The lag of 0.05 s leaves room in the 0.2 s Audi gives that car for the whole way back in, the shaft's run-up included; the
// pedal and slip at which the axle is wanted are DECOUPLE_ESTIMATE's.
//
// The final drive, 5.302, is the data sheet's one figure. It is written for the front axle, and the rear one's is our
// reading of it: the dog goes in only if the shaft can be brought to the wheels' speed (checkAxles). Estimated: the joints
// and the propshaft's way, from the coupling's middle 14 cm behind the back wall of the reconstructed gearbox; every
// shaft's size, the wheel.

import { DECOUPLE_ESTIMATE } from '../../drivetrain/decouple-estimates.ts';
import type { Driveline } from '../../drivetrain/driveline-record.ts';

export const AUDI_Q5_FY: Driveline = {
  car: 'audi-q5-fy',
  power: { gearbox: 'audi-0cj' },
  driven: 'both',
  transfer: null,
  link: {
    kind: 'coupling', primary: 'front', coupling: { maxNm: 800, lagS: 0.05, control: 'predictive', decouple: DECOUPLE_ESTIMATE },
    overspeed: 0, place: 'gearbox', decoupler: 'right',
  },
  front: {
    finalDrive: { ratio: 5.302, teeth: null, kind: 'spiral-bevel' },
    device: { kind: 'open' },
    shaft: { tubeOuterMm: 26, tubeWallMm: 8, couplingNmPerRad: null, ujoints: 0, centreBearing: false, lengthM: 0.45 },
    halfshaft: { diameterMm: 28, lengthM: 0.55 },
    hubRatio: null,
  },
  rear: {
    finalDrive: { ratio: 5.302, teeth: null, kind: 'hypoid' },
    device: { kind: 'open' },
    shaft: { tubeOuterMm: 63.5, tubeWallMm: 1.8, couplingNmPerRad: null, ujoints: 2, centreBearing: true, lengthM: 1.94 },
    halfshaft: { diameterMm: 27, lengthM: 0.55 },
    hubRatio: null,
  },
  brake: null,
  clutch: null,
  wheelInertia: 1.4,
  driveline: {
    diffOutputs: { front: [0, 0.13, 0.335], rear: [-2.82, 0.17, 0.335] },
    propshaft: {
      points: [
        [-0.64, 0, 0.335],
        [-1.61, 0, 0.305],
        [-2.58, 0, 0.335],
      ],
    },
    frontShaft: 'inside',
  },
  sources: [
    'https://uploads.audi-mediacenter.com/system/production/car_motorizations/1120/file_de/cea98844230377952a6f24d0db8d613766f88572/TD-Audi-Q5-45-TFSI-quattro-S_tronic-195kW-MHEV_240402.pdf',
    'https://audi-technology-portal.de/en/download?file=1406',
    'https://www.audi-technology-portal.de/en/download?file=1602',
    'https://static.nhtsa.gov/odi/tsbs/2018/MC-10153124-9999.pdf',
    'https://static.nhtsa.gov/odi/tsbs/2018/MC-10144688-9999.pdf',
    'https://static.nhtsa.gov/odi/tsbs/2015/MC-10118336-9999.pdf',
    'https://www.audi.com/en/press-releases/intelligent-integrated-instantly-available-quattro-ultra-in-the-audi-a6-allroad-18362/download',
  ],
  unverified: [
    'link.coupling.lagS',
    'link.coupling.decouple',
    'front.shaft',
    'front.halfshaft',
    'front.finalDrive.kind',
    'rear.finalDrive',
    'rear.shaft',
    'rear.halfshaft',
    'wheelInertia',
    'driveline.diffOutputs',
    'driveline.propshaft',
    'driveline.frontShaft',
  ],
};
