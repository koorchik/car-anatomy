// A recorded launch (k2-record.ts) as the frames the drivetrain section's 3D draws (stage V5c): the angles of the shafts
// for the driveline (driveline-frame.ts), the loads, forces, slips and torques for the overlays (overlay-frame.ts). It is
// to a recorded run what OneAxleFlow is to a live rig. Pure: no DOM, no three.js, no text. Wheels go FL, FR, RL, RR.

import type { AxleName, Driveline } from '../drivetrain/driveline-record.ts';
import { SIDE_CLUTCH_LEFT, SIDE_CLUTCH_RIGHT, sideClutchMaxNm, vectoringOverspeed } from '../drivetrain/vectoring-axle.ts';
import { type Kilowatts, type Metres, type NewtonMetres, type NewtonMetresPerRad, type Newtons, RAD_S_PER_RPM, type Radians, type RadPerS, type Seconds, type Watts } from '../shared/units.ts';
import type { CarBody } from '../vehicle/car.ts';
import { lateralPeakN, longitudinalPeakN } from '../vehicle/tyre.ts';
import type { MfSet } from '../vehicle/tyre-data.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { motorPowerShare, type DrivelineFrame, type DrivelineGround } from './driveline-frame.ts';
import { carChannel, K2_STRIDE, newK2Moment, sampleK2, type K2Moment, type K2Record } from './k2-record.ts';
import { driveYawNm, PeakSlip, twistEnergyJ, type OverlayFrame } from './overlay-frame.ts';

/** The wheel of each clutch a wheel has for itself, by the core's id: behind an axle's prefix, or without one on a car's one driven axle. */
const SIDE_IDS: Readonly<Record<string, number>> = { [`front-${SIDE_CLUTCH_LEFT}`]: 0, [`front-${SIDE_CLUTCH_RIGHT}`]: 1, [`rear-${SIDE_CLUTCH_LEFT}`]: 2, [`rear-${SIDE_CLUTCH_RIGHT}`]: 3 };
const share = (w: number, full: number): number => Math.min(1, Math.abs(w) / full);
const mean = (a: ArrayLike<number>, axle: number): number => (a[2 * axle]! + a[2 * axle + 1]!) / 2;

export interface PoseCar {
  car: Pick<CarBody, 'body'>;
  driveline: Pick<Driveline, 'front' | 'rear'> & Partial<Pick<Driveline, 'transfer' | 'link'>>;
  tyre: MfSet;
  /** The rear axle's tyre where a run gives each axle one of its own size; absent: the same on all four wheels. */
  tyreRear?: MfSet;
  /** The road's friction as a share of the dry one's, and what is drawn under the wheels. */
  surfaceMu: number;
  ground: DrivelineGround;
  /** Ids of the shafts and the clutches the overlays label, in their order (LayoutStage). */
  shafts: readonly string[];
  clutches: readonly string[];
  stiffness: { half: NewtonMetresPerRad; prop: NewtonMetresPerRad };
  /** The power that lights an axle's shaft fully, W; a halfshaft lights at half of it. */
  fullW: Watts;
  /** Peak power of the front and the rear motor, kW, on a car with a motor on each axle. */
  motorKw?: readonly [Kilowatts, Kilowatts];
}

/** @source drivetrains/numerics */
export class LaunchPose {
  readonly record: K2Record;
  readonly moment: K2Moment = newK2Moment();
  private readonly car: PoseCar;
  /** Of the front and the rear tyre. */
  private readonly peaks: readonly [PeakSlip, PeakSlip];
  /** The crankshaft's angle at every sample, rad: the record keeps its speed. */
  private readonly crank: Float64Array;
  private at = 0;
  private readonly grounds: readonly DrivelineGround[];
  /** The angle of the shaft to a rear axle that runs ahead of its wheels, rad, a sample; null where the wheels tell it. */
  private readonly ahead: Float64Array | null;
  /** The most the coupling between the axles holds, N·m; 0 without one. */
  private readonly clampNm: number;
  /** An axle a dog cuts off (`decoupler`): which, the side of its cut halfshaft, and the angle of its pinion, rad, a sample. */
  private readonly cut: { axle: 0 | 1; side: 0 | 1; pinion: Float64Array } | null = null;
  /** The body's pose the car stands in on the line: the picture leans from it. */
  private readonly rest: { heave: number; pitch: number };

  constructor(car: PoseCar, record: K2Record) {
    this.car = car;
    this.record = record;
    this.peaks = [new PeakSlip(car.tyre), new PeakSlip(car.tyreRear ?? car.tyre)];
    this.grounds = [car.ground, car.ground, car.ground, car.ground];
    this.crank = this.turned(carChannel('rpm'), RAD_S_PER_RPM);
    this.ahead = car.driveline.rear?.device.kind === 'twin-clutch' ? this.turned(carChannel('shaftRearRad'), 1) : null;
    const { link } = car.driveline;
    this.clampNm = link?.kind === 'coupling' ? link.coupling.maxNm : 0;
    if (link?.kind === 'coupling' && link.decoupler) {
      const axle = link.primary === 'front' ? 1 : 0;
      this.cut = { axle, side: link.decoupler === 'left' ? 0 : 1, pinion: this.turned(carChannel(axle ? 'shaftRearRad' : 'shaftFrontRad'), 1) };
    }
    const { heave, pitch } = sampleK2(record, 0 as Seconds, this.moment);
    this.rest = { heave, pitch };
  }

  /** A speed of the record summed to an angle a sample, rad. */
  private turned(channel: number, scale: number): Float64Array {
    const { data, samples, sampleS } = this.record;
    const out = new Float64Array(samples);
    for (let i = 1; i < samples; i++) out[i] = out[i - 1]! + ((data[(i - 1) * K2_STRIDE + channel]! + data[i * K2_STRIDE + channel]!) / 2) * scale * sampleS;
    return out;
  }

  /** Such an angle at the moment read. */
  private angleAt(angle: Float64Array): number {
    const i = Math.min(Math.floor(this.at), Math.max(0, angle.length - 2));
    return angle[i]! + ((angle[i + 1] ?? angle[i]!) - angle[i]!) * (this.at - i);
  }

  /** Reads the record `t` seconds into the run; everything below is of that moment. */
  read(t: Seconds): K2Moment {
    this.at = Math.min(Math.max(t / this.record.sampleS, 0), this.record.samples - 1);
    return sampleK2(this.record, t, this.moment);
  }

  /** The body against its rest on the line: up, m, and nose down, rad. */
  body(): { heaveM: Metres; pitch: Radians } {
    return { heaveM: (this.moment.heave - this.rest.heave) as Metres, pitch: (this.moment.pitch - this.rest.pitch) as Radians };
  }

  frame(out: DrivelineFrame): void {
    const { moment: m, car } = this;
    const { angles } = out;
    angles.engine = this.angleAt(this.crank) as Radians;
    let prop = 0;
    let driven = 0;
    for (const a of [0, 1] as const) {
      const axle = a === 0 ? car.driveline.front : car.driveline.rear;
      const at = angles.axles[a]!;
      const hub = axle?.hubRatio ?? 1;
      for (const s of [0, 1] as const) at.sides[s] = (m.angle[2 * a + s]! * hub) as Radians;
      at.diffCase = (mean(m.angle, a) * hub) as Radians;
      at.prop = at.pinion = (at.diffCase * (axle?.finalDrive.ratio ?? 1)) as Radians;
      const unit = axle?.device;
      if (a === 1 && this.ahead && unit?.kind === 'twin-clutch') {
        // The housing goes with the shaft, ahead of the wheels: what they slip by shows in the packs.
        at.prop = at.pinion = this.angleAt(this.ahead) as Radians;
        at.diffCase = ((at.pinion * (1 + vectoringOverspeed(unit))) / axle!.finalDrive.ratio) as Radians;
        const pressed = (out.sideClutches ??= [0, 0, 0, 0]) as number[];
        for (const k of [2, 3] as const) pressed[k] = m.sideNm[k]! / sideClutchMaxNm(unit);
      }
      if (axle && this.cut?.axle === a) {
        // With the dog out the shaft stands while the wheels roll; the differential shares its turning with the whole halfshaft.
        at.prop = at.pinion = this.angleAt(this.cut.pinion) as Radians;
        at.diffCase = (at.pinion / axle.finalDrive.ratio) as Radians;
        at.sides[this.cut.side] = (2 * at.diffCase - at.sides[1 - this.cut.side]!) as Radians;
        continue;
      }
      if (axle) {
        prop += at.prop;
        driven++;
      }
    }
    angles.centreCase = (driven ? prop / driven : 0) as Radians;
    // Written on every car: the frame may have been another's before.
    out.coupling = this.clampNm ? share(m.couplingNm, this.clampNm) : 0;
    out.decoupled = this.cut !== null && m.apart > 0.5;
    // A launch is in the high range: its gear turns with the centre, the low one idles at its own ratio.
    const { transfer } = car.driveline;
    angles.rangeHigh = angles.centreCase;
    angles.rangeLow = (transfer ? (angles.centreCase * transfer.high) / transfer.low : 0) as Radians;
    const glow = out.glowWheels as number[];
    for (let k = 0; k < WHEELS; k++) {
      angles.wheels[k] = m.angle[k]! as Radians;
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
        motors[a] = car.motorKw[a] ? motorPowerShare(nm as NewtonMetres, (mean(m.omega, a) * ratio) as RadPerS, car.motorKw[a]) : 0;
      }
    }
    out.glowFront = share(m.shaftFrontNm * m.shaftFrontRad, car.fullW);
    out.glowRear = share(m.shaftRearNm * m.shaftRearRad, car.fullW);
  }

  overlay(out: OverlayFrame): void {
    const { moment: m, car } = this;
    const { surfaceMu } = car;
    for (let k = 0; k < WHEELS; k++) {
      const tyre = k < 2 ? car.tyre : (car.tyreRear ?? car.tyre);
      const fz = Math.max(0, m.fz[k]!);
      out.fz[k] = fz;
      out.fx[k] = m.fx[k]!;
      out.fy[k] = m.fy[k]!;
      out.dx[k] = longitudinalPeakN(tyre, fz as Newtons, 0, surfaceMu);
      out.dy[k] = lateralPeakN(tyre, fz as Newtons, 0, surfaceMu);
      out.kappa[k] = m.kappa[k]!;
      out.kappaPeak[k] = this.peaks[k < 2 ? 0 : 1].at(fz as Newtons, surfaceMu);
      out.locked[k] = out.steer[k] = out.groundM[k] = 0;
      out.brakeW[k] = m.brakeNm[k]! * Math.abs(m.omega[k]!);
    }
    out.yawNm = driveYawNm(m.fx, [car.car.body.trackFrontM, car.car.body.trackRearM]);
    car.shafts.forEach((id, i) => {
      const [axle, side] = id.startsWith('prop-') ? [id.slice(5), null] : id.split('-');
      // The record has the torque on the hub: ahead of a reduction there the halfshaft carries that much less.
      const hub = car.driveline[axle as AxleName]?.hubRatio ?? 1;
      const nm = side ? m.driveNm[(axle === 'front' ? 0 : 2) + (side === 'left' ? 0 : 1)]! / hub : axle === 'front' ? m.shaftFrontNm : m.shaftRearNm;
      out.shaftNm[i] = nm;
      out.shaftJ[i] = twistEnergyJ(nm as NewtonMetres, side ? car.stiffness.half : car.stiffness.prop);
    });
    car.clutches.forEach((id, i) => (out.clutchW[i] = id === 'clutch' ? Math.abs(m.crankNm * m.clutchSlip) : (SIDE_IDS[id] === undefined ? 0 : m.sideW[SIDE_IDS[id]!]!)));
  }
}
