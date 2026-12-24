// The bounds a driveline puts on the split of its force (stage V9a): from the description the core itself is built of to
// the LinkLaw of link-law.ts, so the designer's quasi-static figures read the same centre, coupling and clutches the
// runs step, without building a core on every change. Torques at the centre's outputs become forces at an axle's tyres
// by its own ratio, loss and rolling radius. No DOM, no text.

import { drivenRatio } from '../../drivetrain/awd.ts';
import { primaryAxle, type AxleName, type CentreDef } from '../../drivetrain/awd-car.ts';
import { COUPLING_FULL_SLIP, taperShare } from '../../drivetrain/control/coupling.ts';
import { TWIN_CLUTCH_MAX_SHARE } from '../../drivetrain/control/vectoring.ts';
import { awdCarOf, type Driveline, type DrivenAxle } from '../../drivetrain/driveline-record.ts';
import { FINAL_DRIVE_EFFICIENCY, HELICAL_TBR_ESTIMATE, lockOfTbr } from '../../drivetrain/final-drive.ts';
import type { TwinClutchDef } from '../../drivetrain/vectoring-axle.ts';
import { type Metres, type MetresPerS, Newtons, type Seconds } from '../../shared/units.ts';
import { ONE_AXLE, type LinkLaw } from './link-law.ts';

export interface LinkAxle {
  /** Turns of the axle's shaft per turn of its wheels, with the overspeed of an axle behind a coupling, and the loss. */
  ratio: number;
  efficiency: number;
  radiusM: Metres;
  /** Two clutches in place of the differential. */
  twin: TwinClutchDef | null;
}

/** What stands between two axles that one shaft drives. */
export interface LinkParts {
  centre: CentreDef;
  front: LinkAxle;
  rear: LinkAxle;
}

/** The link of a driveline with a gearbox and both axles driven. */
export function linkPartsOf(d: Driveline, radii: Record<AxleName, Metres>): LinkParts {
  const { centre } = awdCarOf(d);
  const axle = (name: AxleName): LinkAxle => {
    const { finalDrive, hubRatio, device }: DrivenAxle = d[name]!;
    return {
      ratio: drivenRatio({ finalDrive, ...(hubRatio === null ? {} : { hubRatio }) }, name, centre),
      efficiency: FINAL_DRIVE_EFFICIENCY[finalDrive.kind],
      radiusM: radii[name],
      twin: device.kind === 'twin-clutch' ? device : null,
    };
  };
  return { centre, front: axle('front'), rear: axle('rear') };
}

/** What the driver and the car's control have closed, and how the car moves. */
export interface LinkState {
  /** Seconds since the clutches of the link were asked to close: a coupling's lag runs from there. */
  t: Seconds;
  /** Road speed, m/s, and the slip the better-driven tyres run at, which is what a slip-driven link feels. */
  v: MetresPerS;
  slip: number;
  /** The driver has closed every lock the link has: the centre's dog, a part-time drive's. */
  locked: boolean;
  /** The clutch beside the centre gears is shut, which no dog is: electronics shuts it to pull away and opens it to turn. */
  clutched: boolean;
}

/** Below this road speed the tyres' slip is that of this speed, m/s (runs.ts). @source drivetrains/designer-launch */
const SLIP_SPEED = 3;

/** Force at an axle's tyres from 1 N·m on its shaft, N. */
export const gain = (d: LinkParts, axle: AxleName): number => (d[axle].ratio * d[axle].efficiency) / d[axle].radiusM;

const any: LinkLaw = { lo: 0, hi: 1, extraN: Newtons(0), capFrontN: Newtons(Number.POSITIVE_INFINITY), capRearN: Newtons(Number.POSITIVE_INFINITY) };

/** What the link allows at this moment. */
export function linkLawOf(d: LinkParts, at: LinkState): LinkLaw {
  const { centre } = d;
  const { device } = centre;
  const primary = primaryAxle(centre);
  if (centre.partTime) return at.locked || centre.partTime.engaged ? any : ONE_AXLE[primary!];
  // Two clutches in place of a differential hang on the other axle's shaft and take no more than their share.
  for (const axle of ['front', 'rear'] as const) {
    const unit = d[axle].twin;
    if (!unit) continue;
    const share = unit.maxShare ?? TWIN_CLUTCH_MAX_SHARE;
    const cap = (2 * unit.maxNm * (1 - Math.exp(-at.t / unit.lagS))) / d[axle].radiusM;
    return axle === 'rear' ? { ...any, lo: 1 - share, capRearN: Newtons(cap) } : { ...any, hi: share, capFrontN: Newtons(cap) };
  }
  if (at.locked && centre.lock) return any;
  // How fast the slipping axle's shaft runs ahead of the other one, rad/s.
  const shaftSlip = (axle: AxleName): number => (at.slip * Math.max(at.v, SLIP_SPEED) * d[axle].ratio) / d[axle].radiusM;
  if (device.kind === 'coupling') {
    const second = primary === 'front' ? 'rear' : 'front';
    const asked = device.control === 'predictive' ? 1 : Math.min(1, shaftSlip(primary!) / COUPLING_FULL_SLIP);
    const nm = device.maxNm * asked * (1 - Math.exp(-at.t / device.lagS)) * (device.taper ? taperShare(device.taper, at.v) : 1);
    return second === 'rear' ? { ...any, capRearN: Newtons(nm * gain(d, 'rear')) } : { ...any, capFrontN: Newtons(nm * gain(d, 'front')) };
  }
  const s = centre.frontShare;
  const g = s * gain(d, 'front') + (1 - s) * gain(d, 'rear');
  const extra = at.clutched ? (centre.clutchNm ?? 0) : 0;
  const gears = (toFront: number, toRear: number, nm: number): LinkLaw => ({ ...any, lo: Math.max(0, s - toRear), hi: Math.min(1, s + toFront), extraN: Newtons((nm + extra) * g) });
  switch (device.kind) {
    case 'locked':
      return any;
    case 'viscous':
      return gears(0, 0, device.nmPerRadS * Math.max(shaftSlip('front'), shaftSlip('rear')));
    case 'torsen':
    case 'helical':
    case 'plate': {
      const lock = device.kind === 'plate' ? (device.lockDrive ?? 0) : lockOfTbr(device.tbr ?? HELICAL_TBR_ESTIMATE);
      return gears(centre.lockToFront ?? lock / 2, centre.lockToRear ?? lock / 2, (device.preloadNm ?? 0) / 2);
    }
    case 'open':
      return gears(0, 0, 0);
  }
}
