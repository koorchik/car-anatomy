// Force laws of the suspension elements. Every force acts along the element's own axis and is positive when it pushes
// the ends apart. It reaches the wheel through the motion ratio by virtual work: F_wheel = F·mr, v_element = −mr·q̇,
// with mr = −dL/dq the element's shortening per metre of bump travel (kinematics.ts). Formulas and their status are in
// docs/suspension-model.md.

import type {
  CubicMetres, Hertz, Kilograms, Metres, MetresPerS, NewtonMetresPerRad, Newtons, NewtonSecondsPerMetre, NewtonsPerMetre, Pascals, SquareMetres,
} from '../shared/units.ts';

/**
 * Coil spring of free length `freeM` at length `lenM`. A progressive coil changes rate from `rate` to `rate2` after
 * `fromM` of compression, blended over 5 mm so the force stays smooth. Seats cannot pull: a spring longer than its
 * free length carries nothing.
 * @source suspension/coil-spring
 */
export function coilForce(rate: NewtonsPerMetre, freeM: Metres, lenM: Metres, rate2 = rate, fromM = Infinity): Newtons {
  const c = freeM - lenM;
  if (c <= 0) return 0 as Newtons;
  return (rate * c + (rate2 - rate) * ramp(c - fromM, 0.005)) as Newtons;
}

/** ∫ of a smoothstep of width w centred on 0: 0 below −w/2, x above +w/2, a parabola between. */
function ramp(x: number, w: number): number {
  if (x <= -w / 2) return 0;
  if (x >= w / 2) return x;
  const u = x + w / 2;
  return (u * u) / (2 * w);
}

/** Compression of a coil that gives force `f` (inverse of coilForce), m. @source suspension/coil-spring */
export function coilCompression(f: Newtons, rate: NewtonsPerMetre, rate2 = rate, fromM = Infinity): Metres {
  if (f <= 0) return 0 as Metres;
  if (rate2 === rate || !Number.isFinite(fromM)) return (f / rate) as Metres;
  let lo = 0;
  let hi = f / Math.min(rate, rate2) + 1;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (coilForce(rate, mid as Metres, 0 as Metres, rate2, fromM) < f) lo = mid;
    else hi = mid;
  }
  return ((lo + hi) / 2) as Metres;
}

/**
 * Elastomer bump stop squeezed by `x` past contact: F = k·x·(1 + (x/x₀)²), x₀ = 0.4·length. Its stiffness grows
 * fourfold at x₀ and keeps growing, so the stop catches the wheel instead of letting it hit metal. Illustrative law.
 * @source suspension/bump-stop
 */
export function bumpStopForce(x: Metres, rate: NewtonsPerMetre, lengthM: Metres): Newtons {
  if (x <= 0) return 0 as Newtons;
  const r = x / (0.4 * lengthM);
  return (rate * x * (1 + r * r)) as Newtons;
}

/** Damper coefficients along the damper: below the knee `compression`/`rebound` N·s/m, above it `highRatio` of that. */
export interface DamperCoeffs { compression: NewtonSecondsPerMetre; rebound: NewtonSecondsPerMetre; kneeMs: MetresPerS; highRatio: number }

/**
 * Damper force for the speed `v` = dL/dt of its length (rebound when v > 0). Opposes the motion, so it is positive
 * (pushes apart) in compression. Piecewise linear: c·v below the knee, then c·v_k + c·r·(v − v_k).
 * @source suspension/damper-law
 */
export function damperForce(v: MetresPerS, d: DamperCoeffs): Newtons {
  const c = v > 0 ? d.rebound : d.compression;
  const s = Math.abs(v);
  const f = s <= d.kneeMs ? c * s : c * d.kneeMs + c * d.highRatio * (s - d.kneeMs);
  return (v > 0 ? -f : f) as Newtons;
}

/**
 * Damper coefficients along the damper for a damping ratio ζ at the wheel, after the OptimumG baseline: the initial
 * slope at the wheel is 4π·ζ·f·m, compression takes 2/3 and rebound 3/2 of it below the knee, 1/3 and 3/4 above it
 * (so both halve past the knee). Along the damper the slope is divided by mr².
 * @source suspension/damper-law
 */
export function dampingFromZeta(
  zeta: number,
  bodyHz: Hertz,
  sprungKg: Kilograms,
  mr: number,
): { compression: NewtonSecondsPerMetre; rebound: NewtonSecondsPerMetre; highRatio: number } {
  const wheel = 4 * Math.PI * zeta * bodyHz * sprungKg;
  const along = wheel / (mr * mr);
  return { compression: ((2 / 3) * along) as NewtonSecondsPerMetre, rebound: ((3 / 2) * along) as NewtonSecondsPerMetre, highRatio: 0.5 };
}

/** Vertical tyre force for a deflection δ (positive when pressed) and its rate. Never pulls: off the road it is 0.
 *  @source suspension/quarter-car */
export function tyreNormalForce(deflM: Metres, deflRate: MetresPerS, kt: NewtonsPerMetre, ct: NewtonSecondsPerMetre): Newtons {
  if (deflM <= 0) return 0 as Newtons;
  const f = kt * deflM + ct * deflRate;
  return (f > 0 ? f : 0) as Newtons;
}

/** Shear modulus of spring steel, Pa (suspensions plan; the textbook value of steel).
 *  @source suspension/physical-constants */
export const STEEL_SHEAR_MODULUS_PA = 79e9;

/**
 * Torsional rate of an anti-roll bar's twisting section, N·m/rad: K_θ = G·π·(d⁴ − d_i⁴)/(32·L) (OptimumG, «Bar
 * Talk»), d_i = d − 2·wall for a tube.
 * @source suspension/bar-torsion
 */
export function swayBarTorsionRate(diameterM: Metres, wallM: Metres | null, spanM: Metres): NewtonMetresPerRad {
  const di = wallM === null ? 0 : Math.max(0, diameterM - 2 * wallM);
  return ((STEEL_SHEAR_MODULUS_PA * Math.PI * (diameterM ** 4 - di ** 4)) / (32 * spanM)) as NewtonMetresPerRad;
}

// ---------------------------------------------------------------------------------------------------------------------
// Gas springs (stage P14-core): an air spring and a hydropneumatic strut obey the same law along their axis. A piston of
// effective area A shortens the element and squeezes a gas of volume V: p·V^n = const, F = (p − p_atm)·A. The air
// spring's gas is the air in its bellows; the hydropneumatic strut pushes incompressible oil into a sphere whose
// nitrogen sits behind a membrane. The rate along the element is k = n·p·A²/V (Firestone's form without the dA/dz term:
// a straight piston, docs/research/suspensions.md 1.3). They part ways when the load changes: levelling keeps the ride
// height by adding air to the bellows (the volume at ride height stays, the pressure follows the load) or oil to the
// strut (the gas keeps its mass and shrinks), docs/suspension-model.md.

/** Atmospheric pressure, Pa. @source suspension/physical-constants */
export const P_ATM_PA = 101325;

/** Polytropic exponent of the gas in a working spring (Firestone, 1.38). @source suspension/gas-spring */
export const GAS_POLYTROPIC_N = 1.38;

/**
 * Gauge pressure of each kind at its static load, Pa: what sizes the piston (A = F/p). Estimates: an air spring of a
 * car at about 6 bar, a hydropneumatic strut at about 50 bar, under the 75 bar its nitrogen is charged to at most
 * (Citroën, docs/research/suspensions.md 1.3). The levelled hydropneumatic law does not depend on it (p ≫ p_atm); the
 * levelled air spring's only through the p_atm term.
 * @source suspension/gas-pressures
 */
export const GAS_STATIC_GAUGE_PA = { air: 6e5, hydro: 50e5 } as const;

export type GasKind = keyof typeof GAS_STATIC_GAUGE_PA;

/** A gas spring as built for a static load at its design length. */
export interface GasSpring {
  kind: GasKind;
  /** Effective piston area, m². */
  areaM2: SquareMetres;
  /** Gas volume and absolute pressure at `designLenM`, m³ and Pa. */
  volumeM3: CubicMetres;
  pressurePa: Pascals;
  designLenM: Metres;
  n: number;
}

/**
 * The gas spring of `kind` that carries `staticN` along its axis at length `lenM` with rate `rateNm` along it there:
 * the piston from the kind's static pressure, then the volume from k = n·p·A²/V.
 * @source suspension/gas-spring
 */
export function gasSpringFor(kind: GasKind, staticN: Newtons, rateNm: NewtonsPerMetre, lenM: Metres): GasSpring {
  const gauge = GAS_STATIC_GAUGE_PA[kind];
  const areaM2 = Math.max(staticN, 1) / gauge;
  const pressurePa = gauge + P_ATM_PA;
  const n = GAS_POLYTROPIC_N;
  return { kind, areaM2: areaM2 as SquareMetres, volumeM3: ((n * pressurePa * areaM2 * areaM2) / rateNm) as CubicMetres, pressurePa: pressurePa as Pascals, designLenM: lenM, n };
}

/** Smallest share of its design volume the gas may be squeezed to: past it the law is held linear (a stop takes over
 *  long before on any real car). @source suspension/gas-spring */
const GAS_MIN_SHARE = 0.1;

/** Force along a gas spring at length `lenM`, N (pushes apart; never pulls). @source suspension/gas-spring */
export function gasSpringForce(g: GasSpring, lenM: Metres): Newtons {
  const v = g.volumeM3 - g.areaM2 * (g.designLenM - lenM);
  const vMin = GAS_MIN_SHARE * g.volumeM3;
  let p: number;
  if (v >= vMin) p = g.pressurePa * (g.volumeM3 / v) ** g.n;
  else {
    const pMin = g.pressurePa * (1 / GAS_MIN_SHARE) ** g.n;
    p = pMin * (1 + (g.n * (vMin - v)) / vMin);
  }
  const f = (p - P_ATM_PA) * g.areaM2;
  return (f > 0 ? f : 0) as Newtons;
}

/** Rate along a gas spring at length `lenM`, N/m: n·p·A²/V (central difference past the volume floor).
 *  @source suspension/gas-spring */
export function gasSpringRate(g: GasSpring, lenM: Metres): NewtonsPerMetre {
  const v = g.volumeM3 - g.areaM2 * (g.designLenM - lenM);
  if (v >= GAS_MIN_SHARE * g.volumeM3) return ((g.n * g.pressurePa * (g.volumeM3 / v) ** g.n * g.areaM2 * g.areaM2) / v) as NewtonsPerMetre;
  const h = 1e-5;
  return ((gasSpringForce(g, (lenM - h) as Metres) - gasSpringForce(g, (lenM + h) as Metres)) / (2 * h)) as NewtonsPerMetre;
}

/**
 * The same gas spring after levelling to a new static load `staticN` at its design length: air is added to the bellows
 * (the volume stays, the pressure follows the load), oil to the hydropneumatic strut (the nitrogen keeps its mass:
 * p·V^n stays). Unlevelled, the spring would instead sink until its force met the load (gasSpringForce).
 * @source suspension/gas-spring
 */
export function levelGasSpring(g: GasSpring, staticN: Newtons): GasSpring {
  const pressurePa = Math.max(staticN, 0) / g.areaM2 + P_ATM_PA;
  const volumeM3 = g.kind === 'air' ? g.volumeM3 : g.volumeM3 * (g.pressurePa / pressurePa) ** (1 / g.n);
  return { ...g, pressurePa: pressurePa as Pascals, volumeM3: volumeM3 as CubicMetres };
}

/** The force law of a chassis or corner spring: a coil (possibly progressive) or, when `gas` is set, a gas spring. */
export interface SpringLaw {
  rate: NewtonsPerMetre;
  rate2: NewtonsPerMetre;
  fromM: Metres;
  freeM: Metres;
  gas?: GasSpring | null;
}

/** Force along any spring at length `lenM`, N. */
export function springForce(s: SpringLaw, lenM: Metres): Newtons {
  return s.gas ? gasSpringForce(s.gas, lenM) : coilForce(s.rate, s.freeM, lenM, s.rate2, s.fromM);
}
