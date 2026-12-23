// The drive of the Tesla Model 3 Long Range AWD (stage V4e): a motor on each axle through a fixed 9:1 and
// nothing but the road between the axles. Power and torque of the motors, their kinds (a permanent-magnet synchronous
// one at the rear, an induction one in front) and the ratio are the owner's manual's.
//
// The manual lists the motors by their codes without saying which pair a variant has: 3D3 in front and 3D5 at the rear
// is our reading of it. It gives each motor's peak power with the speed it comes at (6380 and 6000 rpm), a little past
// the corner of a constant-power map (5974 and 5273 rpm, P/T); the model's map is that simple one.
//
// The top speed of a motor is not published. The manual has 261 km/h for the fastest variant on the same 9:1, some 19 000
// rpm on these tyres, so both get that. Of the differentials the manual says nothing: they
// are taken as open, with the brakes for a lock. The reduction's teeth are not given either; two helical stages is the core's
// assumption for every motor (electric.ts). Halfshafts and the wheels' inertia are estimates.
//
// The pole pairs only tune the motors' sound (motor-sound.ts). The manual has none: three at the rear is what a
// paper in IEEE Transactions on Transportation Electrification takes for its reference, the Model 3's 54-slot, 6-pole
// permanent-magnet motor (White Rose eprint 237117), two in front is an estimate, the usual number for an induction motor.

import type { DrivenAxle, Driveline } from '../../drivetrain/driveline-record.ts';

const AXLE: DrivenAxle = {
  finalDrive: { ratio: 9, teeth: null, kind: 'helical' },
  device: { kind: 'open' },
  shaft: null,
  halfshaft: { diameterMm: 28, lengthM: 0.55 },
  hubRatio: null,
};

export const TESLA_MODEL_3_LR_AWD: Driveline = {
  car: 'tesla-model-3-lr-awd',
  power: {
    motors: {
      front: { maxNm: 219, maxKw: 137, maxRpm: 19000, machine: 'induction', polePairs: 2 },
      rear: { maxNm: 326, maxKw: 180, maxRpm: 19000, machine: 'permanent-magnet', polePairs: 3 },
    },
  },
  driven: 'both',
  transfer: null,
  link: { kind: 'none' },
  front: AXLE,
  rear: AXLE,
  brake: null,
  clutch: null,
  wheelInertia: 1.3,
  driveline: { diffOutputs: {}, propshaft: null },
  sources: [
    'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-E414862C-CFA1-4A0B-9548-BE21C32CAA58.html',
    'https://eprints.whiterose.ac.uk/id/eprint/237117/2/Novel%20Hybrid%20Magnet%20Asymmetric%20Rotors%20for%20Electric%20Vehicles%20_%20Author_accepted_version.pdf',
  ],
  unverified: [
    'power.motors',
    'power.motors.front.maxRpm',
    'power.motors.rear.maxRpm',
    'power.motors.front.polePairs',
    'front.device',
    'rear.device',
    'front.halfshaft',
    'rear.halfshaft',
    'wheelInertia',
  ],
};
