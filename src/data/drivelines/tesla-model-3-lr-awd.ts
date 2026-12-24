// The drive of the Tesla Model 3 Long Range AWD (stage V4e): a motor on each axle through a fixed 9:1 and
// nothing but the road between the axles. The motors' power is what Tesla told the EPA of exactly this car, the Model 3 Long
// Range AWD of 2018: 147 kW in front and 188 kW at the rear (certification summary of test group KTSLV00.0L23, pp. 3 and 5).
// Their torque, their kinds (a permanent-magnet synchronous one at the rear, an induction one in front) and the ratio are
// the owner's manual's.
//
// The manual lists the motors by their codes without saying which pair a variant has, and none of them has 147 or 188 kW:
// 3D3 (137 kW, 219 N·m) in front and 3D5 (180 kW, 326 N·m) at the rear are the nearest, so their torque is our reading.
// With the EPA's power the corner of the constant-power map comes at 6410 and 5507 rpm (P/T).
//
// The top speed of a motor is not published. The manual has 261 km/h for the fastest variant on the same 9:1, some 19 000
// rpm on these tyres, so both get that. Of the differentials the manual says nothing: they
// are taken as open, with the brakes for a lock. The reduction's teeth are not given either; two helical stages is the core's
// assumption for every motor (electric.ts). Halfshafts and the wheels' inertia are estimates.
//
// The pole pairs only tune the motors' sound (motor-sound.ts). The manual has none: three at the rear is what a
// paper in IEEE Transactions on Transportation Electrification takes for its reference, the Model 3's 54-slot, 6-pole
// permanent-magnet motor (White Rose eprint 237117), two in front is an estimate, the usual number for an induction motor.

import { defineDriveline } from '../../drivetrain/define-record.ts';
import type { DrivenAxle } from '../../drivetrain/driveline-record.ts';
import type { Plain } from '../../shared/units.ts';
import { statedDriveline } from './link-stated.ts';

const AXLE: Plain<DrivenAxle> = {
  finalDrive: { ratio: 9, teeth: null, kind: 'helical' },
  device: { kind: 'open' },
  shaft: null,
  halfshaft: { diameterMm: 28, lengthM: 0.55 },
  hubRatio: null,
};

export const TESLA_MODEL_3_LR_AWD = defineDriveline({
  car: 'tesla-model-3-lr-awd',
  power: {
    motors: {
      front: { maxNm: 219, maxKw: 147, maxRpm: 19000, machine: 'induction', polePairs: 2 },
      rear: { maxNm: 326, maxKw: 188, maxRpm: 19000, machine: 'permanent-magnet', polePairs: 3 },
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
  ...statedDriveline('tesla-model-3-lr-awd'),
});
