// A recorded launch (k2-record.ts) as the frames the drivetrain section's 3D draws (stage V5c): the angles of the shafts
// for the driveline (driveline-frame.ts), the loads, forces, slips and torques for the overlays (overlay-frame.ts). It is
// to a recorded run what OneAxleFlow is to a live rig. Pure: no DOM, no three.js, no text. Wheels go FL, FR, RL, RR.

import type { AxleName, Driveline } from '../drivetrain/driveline-record.ts';
import type { CarBody } from '../vehicle/car.ts';
import { lateralPeakN, longitudinalPeakN } from '../vehicle/tyre.ts';
import type { MfSet } from '../vehicle/tyre-data.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { motorPowerShare, type DrivelineFrame, type DrivelineGround } from './driveline-frame.ts';
import { carChannel, K2_STRIDE, newK2Moment, sampleK2, type K2Moment, type K2Record } from './k2-record.ts';
import { driveYawNm, PeakSlip, twistEnergyJ, type OverlayFrame } from './overlay-frame.ts';

const RAD = Math.PI / 30;
const share = (w: number, full: number): number => Math.min(1, Math.abs(w) / full);
const mean = (a: ArrayLike<number>, axle: number): number => (a[2 * axle]! + a[2 * axle + 1]!) / 2;

export interface PoseCar {
  car: Pick<CarBody, 'body'>;
  driveline: Pick<Driveline, 'front' | 'rear'> & Partial<Pick<Driveline, 'transfer'>>;
  tyre: MfSet;
  /** The road's friction as a share of the dry one's, and what is drawn under the wheels. */
  surfaceMu: number;
  ground: DrivelineGround;
  /** Ids of the shafts and the clutches the overlays label, in their order (LayoutStage). */
  shafts: readonly string[];
  clutches: readonly string[];
  stiffness: { half: number; prop: number };
  /** The power that lights an axle's shaft fully, W; a halfshaft lights at half of it. */
  fullW: number;
  /** Peak power of the front and the rear motor, kW, on a car with a motor on each axle. */
  motorKw?: readonly [number, number];
}

export class LaunchPose {
  readonly record: K2Record;
  readonly moment: K2Moment = newK2Moment();
  private readonly car: PoseCar;
  private readonly peak: PeakSlip;
  /** The crankshaft's angle at every sample, rad: the record keeps its speed. */
  private readonly crank: Float64Array;
  private at = 0;
  private readonly grounds: readonly DrivelineGround[];
  /** The body's pose the car stands in on the line: the picture leans from it. */
  private readonly rest: { heave: number; pitch: number };

  constructor(car: PoseCar, record: K2Record) {
    this.car = car;
    this.record = record;
    this.peak = new PeakSlip(car.tyre);
    this.grounds = [car.ground, car.ground, car.ground, car.ground];
    this.crank = new Float64Array(record.samples);
    const rpm = carChannel('rpm');
    for (let i = 1; i < record.samples; i++) this.crank[i] = this.crank[i - 1]! + ((record.data[(i - 1) * K2_STRIDE + rpm]! + record.data[i * K2_STRIDE + rpm]!) / 2) * RAD * record.sampleS;
    const { heave, pitch } = sampleK2(record, 0, this.moment);
    this.rest = { heave, pitch };
  }

  /** Reads the record `t` seconds into the run; everything below is of that moment. */
  read(t: number): K2Moment {
    this.at = Math.min(Math.max(t / this.record.sampleS, 0), this.record.samples - 1);
    return sampleK2(this.record, t, this.moment);
  }

  /** The body against its rest on the line: up, m, and nose down, rad. */
  body(): { heaveM: number; pitch: number } {
    return { heaveM: this.moment.heave - this.rest.heave, pitch: this.moment.pitch - this.rest.pitch };
  }

  frame(out: DrivelineFrame): void {
    const { moment: m, car } = this;
    const { angles } = out;
    const i = Math.min(Math.floor(this.at), Math.max(0, this.crank.length - 2));
    angles.engine = this.crank[i]! + ((this.crank[i + 1] ?? this.crank[i]!) - this.crank[i]!) * (this.at - i);
    let prop = 0;
    let driven = 0;
    for (const a of [0, 1] as const) {
      const axle = a === 0 ? car.driveline.front : car.driveline.rear;
      const at = angles.axles[a]!;
      const hub = axle?.hubRatio ?? 1;
      for (const s of [0, 1] as const) at.sides[s] = m.angle[2 * a + s]! * hub;
      at.diffCase = mean(m.angle, a) * hub;
      at.prop = at.pinion = at.diffCase * (axle?.finalDrive.ratio ?? 1);
      if (axle) {
        prop += at.prop;
        driven++;
      }
    }
    angles.centreCase = driven ? prop / driven : 0;
    // A launch is in the high range: its gear turns with the centre, the low one idles at its own ratio.
    const { transfer } = car.driveline;
    angles.rangeHigh = angles.centreCase;
    angles.rangeLow = transfer ? (angles.centreCase * transfer.high) / transfer.low : 0;
    const glow = out.glowWheels as number[];
    for (let k = 0; k < WHEELS; k++) {
      angles.wheels[k] = m.angle[k]!;
      angles.roads[k] = m.x;
      glow[k] = share(m.driveNm[k]! * m.omega[k]!, car.fullW / 2);
    }
    out.grounds = this.grounds;
    if (car.motorKw) {
      // The record keeps the hubs' torque: at the rotor it is that over the reduction, but for the gears' small loss.
      const motors = (out.motors ??= [0, 0]) as [number, number];
      for (const a of [0, 1] as const) {
        const ratio = (a === 0 ? car.driveline.front : car.driveline.rear)?.finalDrive.ratio ?? 1;
        const nm = (m.driveNm[2 * a]! + m.driveNm[2 * a + 1]!) / ratio;
        motors[a] = car.motorKw[a] ? motorPowerShare(nm, mean(m.omega, a) * ratio, car.motorKw[a]!) : 0;
      }
    }
    out.glowFront = share(m.shaftFrontNm * m.shaftFrontRad, car.fullW);
    out.glowRear = share(m.shaftRearNm * m.shaftRearRad, car.fullW);
  }

  overlay(out: OverlayFrame): void {
    const { moment: m, car } = this;
    const { tyre, surfaceMu } = car;
    for (let k = 0; k < WHEELS; k++) {
      const fz = Math.max(0, m.fz[k]!);
      out.fz[k] = fz;
      out.fx[k] = m.fx[k]!;
      out.fy[k] = m.fy[k]!;
      out.dx[k] = longitudinalPeakN(tyre, fz, 0, surfaceMu);
      out.dy[k] = lateralPeakN(tyre, fz, 0, surfaceMu);
      out.kappa[k] = m.kappa[k]!;
      out.kappaPeak[k] = this.peak.at(fz, surfaceMu);
      out.locked[k] = out.steer[k] = out.groundM[k] = out.brakeW[k] = 0;
    }
    out.yawNm = driveYawNm(m.fx, [car.car.body.trackFrontM, car.car.body.trackRearM]);
    car.shafts.forEach((id, i) => {
      const [axle, side] = id.startsWith('prop-') ? [id.slice(5), null] : id.split('-');
      // The record has the torque on the hub: ahead of a reduction there the halfshaft carries that much less.
      const hub = car.driveline[axle as AxleName]?.hubRatio ?? 1;
      const nm = side ? m.driveNm[(axle === 'front' ? 0 : 2) + (side === 'left' ? 0 : 1)]! / hub : axle === 'front' ? m.shaftFrontNm : m.shaftRearNm;
      out.shaftNm[i] = nm;
      out.shaftJ[i] = twistEnergyJ(nm, side ? car.stiffness.half : car.stiffness.prop);
    });
    car.clutches.forEach((id, i) => (out.clutchW[i] = id === 'clutch' ? Math.abs(m.crankNm * m.clutchSlip) : 0));
  }
}
