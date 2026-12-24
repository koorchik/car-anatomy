// A car with a motor on each axle for the model viewer and the 3D tests that need one without dimensions or with a motor
// taken off: the figures of the Tesla Model 3 Long Range AWD, whose own record is src/data/electric-cars/ and
// src/data/drivelines/tesla-model-3-lr-awd.ts. Nothing a visitor sees reads this file.

import { defineDriveline } from '../src/drivetrain/define-record.ts';
import type { DrivenAxle, Driveline } from '../src/drivetrain/driveline-record.ts';
import type { ElectricInputs } from '../src/scene/driveline/electric-plan.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { Metres, Millimetres } from '../src/shared/units.ts';

const AXLE: DrivenAxle = {
  finalDrive: { ratio: 9, teeth: null, kind: 'helical' },
  device: { kind: 'open' },
  shaft: null,
  halfshaft: { diameterMm: Millimetres(28), lengthM: Metres(0.55) },
  hubRatio: null,
};

/** No car of the site: the sample stands on the bench of the models alone. */
const DEMO_CAR = 'electric-demo' as BodyCarId;

const DRIVELINE = defineDriveline({
  car: DEMO_CAR,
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
});

export const ELECTRIC_DEMO: ElectricInputs = {
  car: {
    id: DEMO_CAR,
    body: { frontShare: 0.499, cgHeightM: Metres(0.46), wheelbaseM: Metres(2.875), trackFrontM: Metres(1.58), trackRearM: Metres(1.58), inertia: null, seat: null },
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
