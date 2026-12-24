// The design as the section's own description of a driveline (stage V9a): what the core, the K2 runs and the 3D take, so
// nothing past here knows that a visitor made it. The donor as made gives back the donor's Driveline, the same object;
// any other design starts from the lane of k2-lanes.ts with the axles it drives, which copies the donor's axle to the
// other end and sizes the shafts, and changes the link and the devices on it. No DOM, no text.

import type { AxleName, CentreDef } from '../../drivetrain/awd-car.ts';
import type { CouplingDef } from '../../drivetrain/control/coupling.ts';
import { DECOUPLE_ESTIMATE } from '../../drivetrain/decouple-estimates.ts';
import { THROUGH_SHAFT, type AxleDevice, type DrivenAxle, type Driveline, type InterAxleLink } from '../../drivetrain/driveline-record.ts';
import { NewtonMetres, Rpm, Seconds } from '../../shared/units.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { laneDriveline, type LaneCar } from '../k2-lanes.ts';
import { applies, factoryDesign, isFactory, placeOf, twinClutchShare } from './constraints.ts';
import { drives, hasDog, onAxle, otherAxle, twinClutchAxle, type DrivelineDesign } from './design.ts';
import { donorOf, type Donor } from './donors.ts';

/** Lag of two clutches on an axle that had none, s: the Focus RS's figure, an estimate there too. @source drivetrains/designer-fitted */
const TWIN_LAG_S = Seconds(0.06);
/** The halfshaft a dog cuts on an axle that had none: the right one, as in the Audi Q5. */
const CUT_SIDE = 'right';
/** Highest speed of a motor on an axle that had none, rpm: the donor's other one's. @source drivetrains/designer-fitted */
const MOTOR_RPM = Rpm(18000);

function deviceOf(d: DrivelineDesign, axle: AxleName, donor: Donor): AxleDevice {
  const kind = onAxle(d, 'device', axle);
  const preloadNm = onAxle(d, 'preload', axle);
  const preload = preloadNm > 0 ? { preloadNm } : {};
  switch (kind) {
    case 'open':
    case 'locked':
      return { kind };
    case 'dog':
      return { kind: 'open', lock: true };
    case 'plate':
      return { kind, lockDrive: onAxle(d, 'lockDrive', axle), lockCoast: onAxle(d, 'lockCoast', axle), ...preload };
    case 'helical':
    case 'torsen':
      return { kind, tbr: onAxle(d, 'tbr', axle), ...preload };
    case 'twin-clutch': {
      const own = donor.own[axle]?.device;
      return { kind, overspeed: d.overspeed, maxNm: onAxle(d, 'clutchNm', axle), lagS: own?.kind === 'twin-clutch' ? own.lagS : TWIN_LAG_S, maxShare: twinClutchShare(donor) };
    }
    case 'superposition':
      return { kind, ratio: onAxle(d, 'stage', axle), maxDeltaNm: onAxle(d, 'clutchNm', axle) };
  }
}

function centreOf(d: DrivelineDesign): CentreDef {
  const base = { frontShare: d.centreSplit, lock: d.centreLock, ...(d.centreClutchNm > 0 ? { clutchNm: d.centreClutchNm } : {}) };
  switch (d.centreDevice) {
    case 'open':
      return { ...base, device: { kind: 'open' } };
    case 'viscous':
      return { ...base, device: { kind: 'viscous', nmPerRadS: d.centreViscous } };
    case 'self-locking':
      return { ...base, device: { kind: 'torsen', ...(d.centrePreload > 0 ? { preloadNm: d.centrePreload } : {}) }, lockToFront: d.lockPlus, lockToRear: d.lockMinus };
  }
}

function linkOf(d: DrivelineDesign, donor: Donor): InterAxleLink {
  const own = donor.own.link;
  if (hasDog(d)) return { kind: 'dog', primary: d.primary, engaged: d.dogEngaged, freewheelHubs: own?.kind === 'dog' && own.freewheelHubs && own.primary === d.primary };
  if (d.cls === 'permanent') return { kind: 'centre', centre: centreOf(d) };
  if (twinClutchAxle(d)) return THROUGH_SHAFT;
  if (d.couplingMode === 'viscous') {
    return { kind: 'centre', centre: { device: { kind: 'viscous', nmPerRadS: d.centreViscous }, frontShare: d.primary === 'front' ? 1 : 0, lock: false } };
  }
  // What the donor's own coupling does besides (a clamp that fades with speed, one that opens on the brakes) stays its own.
  const { decouple, letGo, ...rest } = own?.kind === 'coupling' ? own.coupling : ({} as Partial<CouplingDef>);
  // Where the design cannot have a cut halfshaft (applies) its field says nothing.
  const cut = d.decoupler && applies(d, 'decoupler') ? ((own?.kind === 'coupling' && own.primary === d.primary && own.decoupler) || CUT_SIDE) : undefined;
  // A small coupling brings the shaft up with all it holds. An axle on whole halfshafts can only be let go of, by the same thresholds.
  const { syncNm, ...thresholds } = decouple ?? DECOUPLE_ESTIMATE;
  const rule = cut ? { decouple: { ...thresholds, syncNm: NewtonMetres(Math.min(syncNm, d.couplingNm)) } } : letGo ? { letGo } : decouple ? { letGo: thresholds } : {};
  const place = placeOf(d);
  return {
    kind: 'coupling', primary: d.primary, coupling: { ...rest, maxNm: d.couplingNm, lagS: d.couplingLagS, control: d.couplingMode, ...rule }, overspeed: d.overspeed,
    ...(place === 'gearbox' ? { place } : {}), ...(cut ? { decoupler: cut } : {}),
  };
}

function withMotors(d: DrivelineDesign, donor: Donor): Driveline {
  const { own } = donor;
  if (!('motors' in own.power)) throw new Error(`${own.car}: no motors to set`);
  const { motors } = own.power;
  const maxRpm = motors.front?.maxRpm ?? motors.rear?.maxRpm ?? MOTOR_RPM;
  const axle = (end: AxleName): DrivenAxle | null => (drives(d, end) ? { ...(own[end] ?? own[otherAxle(end)]!), device: deviceOf(d, end, donor) } : null);
  const motor = (end: AxleName) => (drives(d, end) ? { maxRpm, ...motors[end], maxNm: onAxle(d, 'motorNm', end), maxKw: onAxle(d, 'motorKw', end) } : null);
  return { ...own, driven: d.driven, link: d.driven === 'both' ? { kind: 'none' } : null, power: { motors: { front: motor('front'), rear: motor('rear') } }, front: axle('front'), rear: axle('rear'), brake: brakeOf(d) };
}

const brakeOf = (d: DrivelineDesign): Driveline['brake'] => (d.edl || d.brakeVectoring ? { edl: d.edl, vectoring: d.brakeVectoring } : null);

/**
 * The driveline of a resolved design. `on`: the donor's car with something else in it, a build of the car builder, whose
 * tyres and kind of gearbox the axles are geared for; by default the donor as made.
 */
export function designToDriveline(d: DrivelineDesign, on?: LaneCar): Driveline {
  const donor = donorOf(d.donor);
  if (sameDrive(d)) return donor.own;
  if (donor.kind === 'motors') return withMotors(d, donor);
  const lane = laneDriveline(donor.own, d.driven === 'both' ? 'split' : d.driven === 'front' ? 'fwd' : 'rwd', on ?? { car: donor.car, box: donor.box });
  const factory = factoryDesign(d.donor);
  const link = d.driven === 'both' ? linkOf(d, donor) : null;
  // A coupling may join two axles geared apart; anything that ties them needs them geared alike on their own tyres.
  const loose = donor.own.link?.kind === 'coupling' ? donor.own.link.primary : null;
  const radii = tyreRadiiM(on?.car ?? donor.car);
  const axle = (end: AxleName): DrivenAxle | null => {
    let made = lane[end];
    if (!made) return null;
    if (loose && end !== loose && link && link.kind !== 'coupling') {
      const { ratio } = lane[loose]!.finalDrive;
      made = { ...made, finalDrive: { ...made.finalDrive, ratio: (ratio * radii[end]) / radii[loose] } };
    }
    // The donor's own axle keeps its record's hub gears unless the visitor moved them.
    const hubRatio = d.hub === factory.hub ? made.hubRatio : d.hub === 1 ? null : d.hub;
    return { ...made, device: deviceOf(d, end, donor), hubRatio };
  };
  const both = d.driven === 'both';
  const high = donor.own.transfer?.high ?? 1;
  return {
    ...lane,
    transfer: both && d.low > 1 ? (d.low === factory.low ? (donor.own.transfer ?? { high, low: d.low * high }) : { high, low: d.low * high }) : null,
    link,
    front: axle('front'),
    rear: axle('rear'),
    brake: brakeOf(d),
  };
}

/** The donor's driveline as made: nothing changed, or only the body's height of its centre of mass. */
const sameDrive = (d: DrivelineDesign): boolean => isFactory({ ...d, cgHeightM: factoryDesign(d.donor).cgHeightM });
