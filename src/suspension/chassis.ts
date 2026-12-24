// A whole chassis built from its spec: both axles (chassis-axle.ts), where the four corners sit, the sprung body
// derived from the whole-car body, the static loads, and each corner's spring made for this car, so it stands at its
// design ride height on the tyres' static deflection. ChassisSim and statics.ts run on it. Conventions are at the top
// of kinematics.ts; the frame of the chassis is the CG frame of src/vehicle/car.ts: origin on the road under the whole
// car's centre of mass, x forward, y left, z up.
//
// The sprung body is the whole car of VehicleBody without the four unsprung corners, taken as point masses at the
// wheel centres at rest (their own spin inertia is left out): m_s = m − Σm_u, its centre of mass and its inertias
// about it by the parallel-axis theorem. NHTSA measures the whole car, so this is how the body equations get theirs
// (suspensions plan, the data types).

import {
  G, Kilograms, Metres, NewtonMetresPerRad, type KilogramSquareMetres, type Newtons, type NewtonSecondsPerMetre, type NewtonsPerMetre, type Radians,
} from '../shared/units.ts';
import type { AnyAxleLinkage, AxleSpec, ChassisAxleSpec, ChassisSpec, SprungBody, SwayBarSpec } from './spec.ts';
import { ChassisAxle, newWheelSample, type WheelSample } from './chassis-axle.ts';
import { bumpStopForce, coilCompression, gasSpringFor, swayBarTorsionRate, type DamperCoeffs, type GasSpring } from './forces.ts';
import { thirdSpringRatio } from './rocker.ts';
import { axleVertical } from './chassis-tyres.ts';
import { bodyInertia, type BodyInertia } from '../vehicle/body-estimate.ts';

/** Corner order everywhere in the chassis: front left, front right, rear left, rear right. */
export const CORNERS = ['FL', 'FR', 'RL', 'RR'] as const;

export interface ChassisCorner {
  /** 0 front, 1 rear. */
  axle: 0 | 1;
  side: 'left' | 'right';
  /** Wheel centre at design relative to the whole car's centre of mass, m (y negative on the right). */
  x: Metres;
  y: Metres;
  unsprungKg: Kilograms;
  /** Tyre load and the load the suspension carries at rest, N. */
  staticN: Newtons;
  sprungN: Newtons;
  /** Wheel centre height at design (the axle's) and at rest on the tyre's static deflection, m. */
  designWheelZM: Metres;
  restWheelZM: Metres;
  spring: {
    rate: NewtonsPerMetre;
    rate2: NewtonsPerMetre;
    fromM: Metres;
    /** Free length that holds the car at design height, m, and the force along the spring at rest, N. */
    freeM: Metres;
    staticN: Newtons;
    /** An air spring or hydropneumatic strut built for this static load at its design length (forces.ts); null for a
     *  coil, a torsion bar or a leaf. Read through springForce. */
    gas: GasSpring | null;
  };
  damper: DamperCoeffs;
  /** Damper length where the bump stop touches and where the damper tops out, m. */
  bumpStop: { contactM: Metres; lengthM: Metres; rate: NewtonsPerMetre };
  topOutM: Metres;
  tyre: { kt: NewtonsPerMetre; ct: NewtonSecondsPerMetre; freeRadiusM: Metres };
}

export interface Chassis {
  spec: ChassisSpec;
  axles: readonly [ChassisAxle, ChassisAxle];
  corners: readonly [ChassisCorner, ChassisCorner, ChassisCorner, ChassisCorner];
  massKg: Kilograms;
  frontShare: number;
  /** Whole car's centre of mass height, m, and distances from it to the front and rear axles, m. */
  cgHeightM: Metres;
  a: Metres;
  b: Metres;
  wheelbaseM: Metres;
  /** Axle x positions in the CG frame: [a, −b]. */
  axleX: readonly [Metres, Metres];
  /** Tracks at design (between the contact points), m. */
  tracks: readonly [Metres, Metres];
  inertia: BodyInertia;
  sprung: SprungBody;
  /** Torsional rate of each axle's anti-roll bar (N·m/rad, 0 without one) and its arm, m. */
  bars: readonly [{ rate: NewtonMetresPerRad; armM: Metres }, { rate: NewtonMetresPerRad; armM: Metres }];
  /** Torsional rate of a twist beam (N·m/rad, 0 on other axles). */
  beamTorsion: readonly [NewtonMetresPerRad, NewtonMetresPerRad];
  /** Third spring of each axle at the wheels, linearised at design: each wheel gets thirdRate·(q_L + q_R) of support,
   *  N/m (k₃·mr₃², 0 without one). It adds 2·thirdRate per wheel in heave and nothing in roll. */
  thirdRates: readonly [NewtonsPerMetre, NewtonsPerMetre];
  /** Each axle's share of the lateral force in a steady turn (the front's is b/L, the static front share). */
  lateralShare: readonly [number, number];
  /** The body at rest relative to design: heave of the sprung centre of mass, pitch (nose down positive), and the
   *  wheel centres' heights above the road. Every corner sits at travel 0. */
  rest: { z: Metres; pitch: Radians; wheelZ: readonly [Metres, Metres, Metres, Metres] };
  /** Each corner's elastic support at rest (springs and stops through their motion ratios), N: the sprung load. */
  restSupportN: readonly [Newtons, Newtons, Newtons, Newtons];
}

function damperOf(axle: ChassisAxleSpec): DamperCoeffs {
  const d = axle.axle.damper;
  return { compression: d.compression, rebound: d.rebound, kneeMs: d.kneeMs, highRatio: d.highRatio };
}

/** How buildChassis makes its axles. `windowM` builds their tables only that far around design (ChassisAxle): enough
 *  for everything read at rest, not for running the car. `axle` makes (or reuses) each axle instead. */
export interface BuildChassisOptions {
  windowM?: Metres;
  axle?: (axle: AxleSpec<AnyAxleLinkage>, bar: SwayBarSpec | null) => ChassisAxle;
}

/** Builds the chassis; throws if an axle cannot assemble or cannot hold its load. @source suspension/chassis-dynamics */
export function buildChassis(spec: ChassisSpec, options: BuildChassisOptions = {}): Chassis {
  const body = spec.body;
  const m = body.massKg;
  const fs = body.frontShare;
  const L = body.wheelbaseM;
  if (!(m > 0 && fs > 0 && fs < 1 && L > 0)) throw new Error('The chassis needs a mass, a front share inside (0, 1) and a wheelbase');
  const lon = spec.longitudinal;
  const share = (x: number): boolean => x >= 0 && x <= 1;
  if (!(share(lon.brakeFront) && share(lon.driveFront) && lon.finalDrive > 0 && lon.aeroHeightM >= 0)) {
    throw new Error('The chassis needs brake and drive shares inside [0, 1], a final drive and the height of the drag');
  }
  const a = L * (1 - fs);
  const b = L * fs;
  const h = body.cgHeightM;
  const axleSpecs = [spec.front, spec.rear] as const;
  const makeAxle = options.axle ?? ((axle, bar) => new ChassisAxle(axle, bar, { windowM: options.windowM }));
  const axles = [makeAxle(spec.front.axle, spec.front.swayBar), makeAxle(spec.rear.axle, spec.rear.swayBar)] as const;
  const axleX = [a as Metres, -b as Metres] as const;

  // Design samples of each axle.
  const sL = newWheelSample();
  const sR = newWheelSample();
  const corners: ChassisCorner[] = [];
  const restSupport: number[] = [];
  const tracks: number[] = [];
  for (const k of [0, 1] as const) {
    const ax = axles[k];
    const as = axleSpecs[k];
    const mu = as.unsprungKg;
    if (!(mu > 0)) throw new Error('Each corner needs an unsprung mass');
    ax.sample(0, 0, sL, sR);
    tracks.push(sL.contactY - sR.contactY);
    const share = k === 0 ? fs : 1 - fs;
    const staticN = (m * G * share) / 2;
    const sprungN = staticN - mu * G;
    if (!(sprungN > 0)) throw new Error('The unsprung corners weigh more than the axle carries');
    const tyreData = axleVertical(spec.tyre, as);
    const kt = tyreData.ktNm;
    const freeRadiusM = as.tyreRadiusM ?? tyreData.freeRadiusM;
    const restWheelZM = freeRadiusM - staticN / kt;
    // Damper stops: contact a gap short of the design length, top-out at full droop.
    const bump = as.axle.bumpStop;
    const droop = -as.axle.travel.droopM;
    const top = [newWheelSample(), newWheelSample()];
    ax.sample(droop, droop, top[0]!, top[1]!);
    const stops = [sL, sR].map((s, i) => ({ contactM: s.damperLen - bump.gapM, topOutM: top[i]!.damperLen }));
    // Stop forces at rest along each damper (none on a sane design), then the springs carry the rest: per side
    // F_L·mr_L + F_R·mrX_R = load_L and F_L·mrX_L + F_R·mr_R = load_R.
    const stopAt = (s: WheelSample, i: number): number => {
      const st = stops[i]!;
      if (s.damperLen < st.contactM) return bumpStopForce((st.contactM - s.damperLen) as Metres, bump.rate, bump.lengthM);
      if (s.damperLen > st.topOutM) return -bumpStopForce((s.damperLen - st.topOutM) as Metres, bump.rate, bump.lengthM);
      return 0;
    };
    const fStop = [stopAt(sL, 0), stopAt(sR, 1)];
    const loadL = sprungN - fStop[0]! * sL.mrDamper - fStop[1]! * sR.mrDamperCross;
    const loadR = sprungN - fStop[0]! * sL.mrDamperCross - fStop[1]! * sR.mrDamper;
    const det = sL.mrSpring * sR.mrSpring - sR.mrSpringCross * sL.mrSpringCross;
    const fL = (loadL * sR.mrSpring - sR.mrSpringCross * loadR) / det;
    const fR = (sL.mrSpring * loadR - sL.mrSpringCross * loadL) / det;
    const spring = as.axle.spring;
    const rate = spring.rate;
    const rate2 = spring.progressive ? spring.progressive.rate : rate;
    const fromM = spring.progressive ? spring.progressive.fromM : Infinity;
    for (const [i, s, f] of [[0, sL, fL], [1, sR, fR]] as const) {
      if (!(f > 0)) throw new Error('A spring of the chassis would have to pull to hold the car');
      corners.push({
        axle: k,
        side: i === 0 ? 'left' : 'right',
        x: (axleX[k] + s.wheelX) as Metres,
        y: s.wheelY as Metres,
        unsprungKg: mu,
        staticN: staticN as Newtons,
        sprungN: sprungN as Newtons,
        designWheelZM: s.wheelZ as Metres,
        restWheelZM: restWheelZM as Metres,
        spring: {
          rate,
          rate2,
          fromM: fromM as Metres,
          freeM: (s.springLen + coilCompression(f as Newtons, rate, rate2, fromM)) as Metres,
          staticN: f as Newtons,
          gas: spring.kind === 'air' || spring.kind === 'hydro' ? gasSpringFor(spring.kind, f as Newtons, rate, s.springLen as Metres) : null,
        },
        damper: damperOf(as),
        bumpStop: { contactM: stops[i]!.contactM as Metres, lengthM: bump.lengthM, rate: bump.rate },
        topOutM: stops[i]!.topOutM as Metres,
        tyre: { kt: kt as NewtonsPerMetre, ct: tyreData.ctNsm as NewtonSecondsPerMetre, freeRadiusM: freeRadiusM as Metres },
      });
      restSupport.push(sprungN);
    }
  }

  // The sprung body: the whole car minus four point masses at the wheel centres at rest.
  const inertia = bodyInertia(body, m);
  const mu = corners.reduce((s, c) => s + c.unsprungKg, 0);
  const ms = m - mu;
  const cgX = -corners.reduce((s, c) => s + c.unsprungKg * c.x, 0) / ms;
  const hs = (m * h - corners.reduce((s, c) => s + c.unsprungKg * c.restWheelZM, 0)) / ms;
  let ixx = inertia.ixx - ms * (hs - h) ** 2;
  let iyy = inertia.iyy - ms * (cgX ** 2 + (hs - h) ** 2);
  let izz = inertia.izz - ms * cgX ** 2;
  for (const c of corners) {
    const dz = c.restWheelZM - h;
    ixx -= c.unsprungKg * (c.y ** 2 + dz ** 2);
    iyy -= c.unsprungKg * (c.x ** 2 + dz ** 2);
    izz -= c.unsprungKg * (c.x ** 2 + c.y ** 2);
  }
  if (!(ixx > 0 && iyy > 0 && izz > 0)) throw new Error('The unsprung corners take more inertia than the whole car has');
  const sprung: SprungBody = { massKg: ms as Kilograms, cgHeightM: hs as Metres, cgX: cgX as Metres, ixx: ixx as KilogramSquareMetres, iyy: iyy as KilogramSquareMetres, izz: izz as KilogramSquareMetres };

  // At rest every corner sits at travel 0: the body over each corner is where its wheel centre's rest height puts it.
  const zc = corners.map((c) => c.restWheelZM - c.designWheelZM);
  const zf = (zc[0]! + zc[1]!) / 2;
  const zr = (zc[2]! + zc[3]!) / 2;
  const pitch = (zr - zf) / L;
  const z = zf + (a - cgX) * pitch;

  const bar = (as: ChassisAxleSpec): { rate: NewtonMetresPerRad; armM: Metres } =>
    as.swayBar ? { rate: swayBarTorsionRate(as.swayBar.diameterM, as.swayBar.wallM, as.swayBar.spanM), armM: as.swayBar.armM } : { rate: NewtonMetresPerRad(0), armM: Metres(1) };
  const torsion = (as: ChassisAxleSpec): NewtonMetresPerRad => (as.axle.linkage.kind === 'twist-beam' ? as.axle.linkage.torsionNmPerRad : NewtonMetresPerRad(0));
  const third = (as: ChassisAxleSpec, k: 0 | 1): number => {
    const t = as.axle.thirdSpring;
    if (!t || as.axle.linkage.kind !== 'links') return 0;
    axles[k].sample(0, 0, sL, sR);
    const mr3 = thirdSpringRatio(as.axle as AxleSpec, t.rockerPoint) * sL.mrSpring;
    return t.rate * mr3 * mr3;
  };

  return {
    spec,
    axles,
    corners: corners as unknown as Chassis['corners'],
    massKg: m,
    frontShare: fs,
    cgHeightM: h,
    a: a as Metres,
    b: b as Metres,
    wheelbaseM: L,
    axleX,
    tracks: [tracks[0]! as Metres, tracks[1]! as Metres],
    inertia,
    sprung,
    bars: [bar(spec.front), bar(spec.rear)],
    beamTorsion: [torsion(spec.front), torsion(spec.rear)],
    thirdRates: [third(spec.front, 0) as NewtonsPerMetre, third(spec.rear, 1) as NewtonsPerMetre],
    lateralShare: [fs, 1 - fs],
    rest: { z: z as Metres, pitch: pitch as Radians, wheelZ: [corners[0]!.restWheelZM, corners[1]!.restWheelZM, corners[2]!.restWheelZM, corners[3]!.restWheelZM] },
    restSupportN: [restSupport[0]! as Newtons, restSupport[1]! as Newtons, restSupport[2]! as Newtons, restSupport[3]! as Newtons],
  };
}
