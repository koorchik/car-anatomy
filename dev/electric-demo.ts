// A car with a motor on each axle for the model viewer and the 3D tests until the site has the record of one (stage
// V4e): the figures of the Tesla Model 3 Long Range AWD that docs/research/drivetrains.md §7.11 takes from its owner's
// manual (wheelbase, tracks, 9:1, the kinds of the motors, 3D3 and 3D5 with their torque and power). Which motor is on
// which axle, the tyres, the centre of mass, the motors' top speed, the shafts and the inertia are assumptions, and
// nothing a visitor sees reads this file.

import type { DrivenAxle, Driveline } from '../src/drivetrain/driveline-record.ts';
import type { ElectricInputs } from '../src/scene/driveline/electric-plan.ts';

const AXLE: DrivenAxle = {
  finalDrive: { ratio: 9, teeth: null, kind: 'helical' },
  device: { kind: 'open' },
  shaft: null,
  halfshaft: { diameterMm: 28, lengthM: 0.55 },
  hubRatio: null,
};

const DRIVELINE: Driveline = {
  car: 'electric-demo',
  power: {
    motors: {
      front: { maxNm: 219, maxKw: 137, maxRpm: 17000, machine: 'induction' },
      rear: { maxNm: 326, maxKw: 180, maxRpm: 17000, machine: 'permanent-magnet' },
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
  sources: [],
  unverified: [],
};

export const ELECTRIC_DEMO: ElectricInputs = {
  car: {
    id: 'electric-demo',
    body: { frontShare: 0.499, cgHeightM: null, wheelbaseM: 2.875, trackFrontM: 1.58, trackRearM: 1.58, inertia: null, seat: null },
    tyre: { size: '235/45 R18', id: 'street' },
  },
  driveline: DRIVELINE,
};

/** The same car with the motor of one axle only. */
export function withOneMotor(axle: 'front' | 'rear'): ElectricInputs {
  const { motors } = DRIVELINE.power as Extract<Driveline['power'], { motors: unknown }>;
  const other = axle === 'front' ? 'rear' : 'front';
  return { ...ELECTRIC_DEMO, driveline: { ...DRIVELINE, driven: axle, link: null, [other]: null, power: { motors: { ...motors, [other]: null } } } };
}
