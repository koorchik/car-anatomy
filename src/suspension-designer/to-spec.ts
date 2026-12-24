// A resolved design as the ChassisSpec that buildChassis, ChassisSim, statics and the 3D read (suspensions plan,
// the designer's chain). The geometry comes from geometry.ts; here go the spring rate (the design's, or the typical
// one for TYPICAL_RIDE_HZ), the damper (a preset's ζ at the corner's ride frequency, as setup.ts makes it, or the
// design's own coefficients, knee and slope), the anti-roll bar on the typical arms and drop links (templates/typical-chassis.ts), the
// masses, the tyre, the brakes and drive, and the road load.
//
// The road load is the generic car's (src/vehicle/constants.ts) unless the design came from a real car (`car`): then it
// is that car's roadLoadCoeffs, its rolling part scaled to the design's mass (rolling resistance is a share of the
// weight); its drag stays the car's, the body being the same. The inertias are estimated from the mass and sizes
// (src/vehicle/body-estimate.ts), or the car's measured ones scaled to the design's mass.

import {
  Degrees,
  Hertz,
  KilogramSquareMetres,
  Metres,
  MetresPerS,
  mmToM,
  Newtons,
  NewtonSecondsPerMetre,
  NewtonsPerMetre,
  NewtonsPerMm,
  nPerMmToNPerM,
  Radians,
} from '../shared/units.ts';
import type { AxleSpec, ChassisAxleSpec, ChassisLongitudinal, ChassisSpec, ChassisSteering, DamperSpec, SolidAxleLinkage, SwayBarSpec } from '../suspension/spec.ts';
import { ackermannArmShare } from '../suspension/steering.ts';
import { STEERED_BEAM_TYPICAL, steeredBeam } from '../suspension/templates/steered-beam.ts';
import { barLinkOf, typicalLongitudinal } from '../suspension/templates/typical-chassis.ts';
import { dampingFromZeta } from '../suspension/forces.ts';
import { DAMPER_PRESETS } from '../suspension/setup.ts';
import { estimateInertia } from '../vehicle/body-estimate.ts';
import { sameDims } from '../tyres/refit.ts';
import type { TyreDims } from '../vehicle/tyre-rating.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import { roadLoadCoeffs } from '../vehicle/road-load.ts';
import { drivingMassKg } from '../vehicle/mass.ts';
import { CARS } from '../data/cars.ts';
import { axleOf, isDriven, TYPICAL_RIDE_HZ, type AxleEnd, type ChassisDesign } from './design.ts';
import { axleGeometry, axleStiffnessNm, freeRadiusM, tyreSizeOf, type AxleGeometry } from './geometry.ts';
import { cornerSprungKg, springForRideHz } from './constraints.ts';
import { publishedLockRad } from './car-steering.ts';
import { thirdSpringRate } from '../suspension/templates/pushrod.ts';

/** Twisting section of a bar: the track less 0.5 m for the bushes and the frame rails (typical-chassis.ts).
 *  @source suspension/typical-bars */
const BAR_INSIDE_TRACK_M = 0.5;
/** Damper knee of a preset: the templates' 0.1 m/s (the preset's slope past it comes from dampingFromZeta). An own
 *  damper takes the design's knee and slope. @source suspension/damper-presets */
const PRESET_KNEE_MS = MetresPerS(0.1);

/** Steer at full lock of the wheel that turns more, degrees, of a car whose turning circle is not published: the typical
 *  compact car then turns in 10.9 m (the middle of the outer tyre), as such cars do. An estimate.
 *  @source suspension/typical-lock */
export const LOCK_TYPICAL_DEG = 38;
/** Pitman arm of a box on an independent axle (with a centre link and an idler arm), m: an estimate, with
 *  which the one page car that has such a box, the Corvair, comes to the ratio its manual prints.
 *  @source suspension/idler-typical */
export const IDLER_PITMAN_ARM_M = 0.1;

/** The lock of a design, degrees: its own, or the one its car's published turning circle asks for, or the typical. */
export function lockShown(d: ChassisDesign): Degrees {
  const own = axleOf(d, 'F').lockDeg;
  if (own !== null) return own;
  const published = publishedLockRad(d.car);
  return Degrees(published === null ? LOCK_TYPICAL_DEG : (published * 180) / Math.PI);
}

/** The steering of a design's front axle. A solid one gets the typical linkage with the design's drag link and arms. */
export function designSteering(d: ChassisDesign, front: ChassisAxleSpec['axle']): ChassisSteering {
  const a = axleOf(d, 'F');
  const link = front.linkage;
  const beam =
    link.kind === 'solid'
      ? steeredBeam(front as AxleSpec<SolidAxleLinkage>, { dragLinkDeg: a.dragLinkDeg, ackermann: a.ackermann, wheelbaseM: mmToM(d.wheelbaseMm) })
      : null;
  return {
    gear: {
      kind: a.steeringGear,
      rackPerRevM: Metres(a.rackMmPerRev / 1000),
      boxRatio: a.boxRatio,
      pitmanArmM: Metres(beam ? STEERED_BEAM_TYPICAL.pitmanArmM : IDLER_PITMAN_ARM_M),
      variable: a.variableRatio,
    },
    assist: a.assist,
    lockInnerRad: Radians((lockShown(d) * Math.PI) / 180),
    beam,
  };
}

/** The Ackermann share the design's steering arms have: its own, or the template's when it keeps them (null). */
export function ackermannShown(d: ChassisDesign): number {
  const own = axleOf(d, 'F').ackermann;
  if (own !== null) return own;
  const spec = axleGeometry(d, 'F').spec;
  return spec.linkage.kind === 'links' ? ackermannArmShare(spec as AxleSpec, mmToM(d.wheelbaseMm)) : STEERED_BEAM_TYPICAL.ackermann;
}

/** What an 'auto' control (controls.ts) shows when the design keeps the model's own value. */
export const autoShown = (d: ChassisDesign, key: string): number => (key === 'lockDegF' ? lockShown(d) : ackermannShown(d));

/** Spring rate along the spring, N/m: the design's, or the typical one for the axle's ride frequency. */
export function springRateNm(d: ChassisDesign, end: AxleEnd, g: AxleGeometry = axleGeometry(d, end)): NewtonsPerMetre {
  const own = axleOf(d, end).springNmm;
  if (own !== null) return NewtonsPerMetre(own * 1000);
  return springForRideHz(cornerSprungKg(d, end), axleStiffnessNm(d, end), g.mrSpring, TYPICAL_RIDE_HZ[end]);
}

/** Body ride frequency over the axle at design, Hz, from the spring at the wheel (and a pushrod's third spring) in
 *  series with the tyre. */
export function rideHz(d: ChassisDesign, end: AxleEnd, g: AxleGeometry = axleGeometry(d, end)): Hertz {
  const a = axleOf(d, end);
  const third = a.layout === 'pushrod' ? a.thirdSpringNmm * 1000 : 0;
  const wheel = springRateNm(d, end, g) * g.mrSpring * g.mrSpring + third;
  const kt = axleStiffnessNm(d, end);
  return Hertz(Math.sqrt((wheel * kt) / (wheel + kt) / cornerSprungKg(d, end)) / (2 * Math.PI));
}

function axleSpec(d: ChassisDesign, end: AxleEnd): ChassisAxleSpec {
  const a = axleOf(d, end);
  const g = axleGeometry(d, end);
  const rate = springRateNm(d, end, g);
  const preset = (zeta: number) => ({ ...dampingFromZeta(zeta, rideHz(d, end, g), cornerSprungKg(d, end), g.mrDamper), kneeMs: PRESET_KNEE_MS });
  const coeffs: Pick<DamperSpec, 'compression' | 'rebound' | 'kneeMs' | 'highRatio'> =
    a.damper === 'custom'
      ? { compression: a.damperCompression, rebound: a.damperRebound, kneeMs: a.damperKneeMs, highRatio: a.damperHighRatio }
      : preset(DAMPER_PRESETS[a.damper]);
  const base = g.spec;
  let linkage = base.linkage;
  // A leaf is its own spring: the solver's leaf takes the same rate.
  if (linkage.kind === 'solid' && linkage.lateral.kind === 'leaf') {
    const solid: SolidAxleLinkage = { ...linkage, lateral: { kind: 'leaf', spec: { ...linkage.lateral.spec, rateNmm: NewtonsPerMm(rate / 1000) } } };
    linkage = solid;
  }
  // A leaf is its own spring; elsewhere the design's kind (an air spring or a hydropneumatic strut has the same rate at
  // design and its own law around it, forces.ts).
  const leaf = linkage.kind === 'solid' && linkage.lateral.kind === 'leaf';
  const kind = leaf || a.springKind === 'coil' ? base.spring.kind : a.springKind;
  const axle = {
    ...base,
    linkage,
    spring: { ...base.spring, kind, rate },
    damper: {
      ...base.damper,
      kind: d.dampers,
      compression: coeffs.compression,
      rebound: coeffs.rebound,
      kneeMs: coeffs.kneeMs,
      highRatio: coeffs.highRatio,
    },
  };
  const third = base.thirdSpring;
  if (third) axle.thirdSpring = { ...third, rate: thirdSpringRate(base as AxleSpec, third.rockerPoint, nPerMmToNPerM(a.thirdSpringNmm)) };
  const swayBar: SwayBarSpec | null =
    a.barMm > 0
      ? {
          diameterM: mmToM(a.barMm),
          wallM: a.barWallMm > 0 ? mmToM(a.barWallMm) : null,
          armM: mmToM(a.barArmMm),
          spanM: Metres(base.track - BAR_INSIDE_TRACK_M),
          ...barLinkOf(base),
        }
      : null;
  return { axle, swayBar, unsprungKg: a.unsprungKg, tyreRadiusM: freeRadiusM(a), tyreSize: tyreSizeOf(a), ...tyreMadeOf(d.car, end, tyreSizeOf(a)) };
}

/** The size the maker of the design's car put on this axle, where the design stands on another; a design that started
 *  from no car has none to be told against, and its own size is what it was made with. */
function tyreMadeOf(car: string | null, end: AxleEnd, size: TyreDims): { tyreMade?: TyreDims } {
  if (car === null || !Object.hasOwn(CARS, car)) return {};
  const { tyre } = CARS[car]!;
  const { widthMm, aspect, rimIn } = parseTyreSize(end === 'F' ? tyre.size : (tyre.sizeRear ?? tyre.size));
  const made: TyreDims = { widthMm, aspect, rimIn };
  return sameDims(size, made) ? {} : { tyreMade: made };
}

/** Brakes, drive and road load of a design. */
export function designLongitudinal(d: ChassisDesign): ChassisLongitudinal {
  const typical = typicalLongitudinal(d.massKg, { frontShare: d.frontShare, cgHeightM: mmToM(d.cgHeightMm), wheelbaseM: mmToM(d.wheelbaseMm) });
  const car = d.car !== null && Object.hasOwn(CARS, d.car) ? CARS[d.car]! : null;
  let roadLoad = typical.roadLoad;
  if (car) {
    const own = roadLoadCoeffs(car);
    const k = d.massKg / drivingMassKg(car);
    roadLoad = { ...own, a: Newtons(own.a * k), b: NewtonSecondsPerMetre(own.b * k), massKg: d.massKg };
  }
  return {
    ...typical,
    brakeFront: d.brakeFront,
    // Inboard brakes send their torque to the wheel through the half-shafts (or sit on a live axle's differential), so
    // only a driven axle can have them; on an undriven one the design's choice waits, as a layout's unread fields do.
    brakeInboard: [d.brakeInboardF && isDriven(d.drive, 'F'), d.brakeInboardR && isDriven(d.drive, 'R')],
    driveFront: d.driveFront,
    finalDrive: d.finalDrive,
    roadLoad,
  };
}

/** The ChassisSpec of a resolved design (resolveChassis); throws on one that is not. */
export function chassisToSpec(d: ChassisDesign): ChassisSpec {
  const front = axleSpec(d, 'F');
  const rear = axleSpec(d, 'R');
  const trackF = front.axle.track;
  const trackR = rear.axle.track;
  const L = d.wheelbaseMm / 1000;
  const car = d.car !== null && Object.hasOwn(CARS, d.car) ? CARS[d.car]! : null;
  const measured = car?.body.inertia ?? null;
  const k = car ? d.massKg / drivingMassKg(car) : 1;
  const inertia = measured
    ? { ixx: KilogramSquareMetres(measured.ixx * k), iyy: KilogramSquareMetres(measured.iyy * k), izz: KilogramSquareMetres(measured.izz * k), source: measured.source }
    : estimateInertia(d.massKg, Metres(L), Metres((trackF + trackR) / 2));
  return {
    id: d.car ?? 'designer',
    body: {
      massKg: d.massKg,
      frontShare: d.frontShare,
      cgHeightM: mmToM(d.cgHeightMm),
      wheelbaseM: Metres(L),
      trackFrontM: trackF,
      trackRearM: trackR,
      inertia,
      seat: null,
    },
    front,
    rear,
    tyre: d.tyre,
    longitudinal: designLongitudinal(d),
    geometry: 'typical',
    steering: designSteering(d, front.axle),
  };
}
