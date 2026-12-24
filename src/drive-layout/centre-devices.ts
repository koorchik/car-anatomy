// The self-locking centres of the Audis with an engine along the car, as the core's law holds them (stage V7b of the
// drivetrains plan; research docs/research/drivetrains.md §6.4): the gears give the front axle s_f of the torque, and
// the lock adds up to k⁺ or takes up to k⁻, T_f = (s_f ± k)·T_case. Audi's Technology Portal gives the most each axle
// can get (files 672, 670 and 668), and k⁺ and k⁻ follow from it; one value for both ways would not make the crown
// gears' 70 % to the front and 85 % to the rear. No DOM, no text.

import type { CentreDef } from '../drivetrain/awd-car.ts';
import type { CentreBody } from './driveline-frame.ts';

export type CentreDeviceId = 'torsen-t1' | 'self-locking' | 'crown-gear';

export interface CentreDevice {
  readonly id: CentreDeviceId;
  /** The year of its first car. */
  readonly year: number;
  /** Share of the torque the gears give the front axle. */
  readonly frontShare: number;
  /** The most of the torque that can go to the front axle, and to the rear one, as Audi writes them. */
  readonly mostFront: number;
  readonly mostRear: number;
  /** What the 3D draws in place of the car's own unit; null: the Torsen the model always has. */
  readonly body: CentreBody | null;
}

/** @source drivetrains/panel-ranges, drivetrains/centre-lock */
export const CENTRE_DEVICES: readonly CentreDevice[] = [
  { id: 'torsen-t1', year: 1986, frontShare: 0.5, mostFront: 0.75, mostRear: 0.75, body: null },
  { id: 'self-locking', year: 2005, frontShare: 0.4, mostFront: 0.6, mostRear: 0.8, body: 'self-locking' },
  { id: 'crown-gear', year: 2010, frontShare: 0.4, mostFront: 0.7, mostRear: 0.85, body: 'crown-gear' },
];

export const centreDevice = (id: CentreDeviceId): CentreDevice => CENTRE_DEVICES.find((d) => d.id === id)!;

/** Thousandths are far past what the published percents say, and they keep 1 − 0.85 at 0.15. */
const round = (v: number): number => Math.round(1000 * v) / 1000;

/** The front axle's share at which the device holds all it can, one way and the other. */
export const shareRange = (d: CentreDevice): readonly [number, number] => [round(1 - d.mostRear), d.mostFront];

/** The device in place of a car's own centre, with nothing of the car's beside it: no lock of the driver's, no set clutch. */
export function centreOf(d: CentreDevice): Partial<CentreDef> {
  const [least, most] = shareRange(d);
  return {
    device: { kind: 'torsen' },
    frontShare: d.frontShare,
    lockToFront: round(most - d.frontShare),
    lockToRear: round(d.frontShare - least),
    lock: false,
    clutchNm: undefined,
    overspeed: undefined,
    partTime: undefined,
  };
}
