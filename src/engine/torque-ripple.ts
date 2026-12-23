// Crank torque over the engine cycle (gearboxes plan, stage 18a): what the cylinders' gas and the pistons' inertia do to
// the crank between one firing and the next, for a dual-mass flywheel and gear rattle to work on. Pure, as the rest of
// src/engine: the table is plain data built once on the main thread and sent with the torque map to the worklet.
//
// Gas. Each cylinder runs an ideal four-stroke loop with its valves at the dead centres: intake at the manifold pressure,
// a polytrope (exponent POLYTROPE) up to TDC and back down, exhaust at the back pressure. The burn adds heat along a
// Wiebe curve, dp/dφ = (n − 1)/V · dQ/dφ − n·p/V · dV/dφ, and is let out at BDC. The pressure equation is linear in the
// starting pressure and the heat, so a cylinder's pressure is p_int·M(φ) + p_exh·X(φ) + Q·B(φ), and the table keeps the
// torque of each part summed over the cylinders with their firing angles. The heat Q of a step is the one whose burn gives
// the map's gross indicated torque: its brake torque plus what it takes to motor the engine at this charge (friction and
// pumping). The loop's own intake and exhaust strokes already pump, so the heat does not pay for the pumping twice. The
// map stays the one source of the mean, and what this adds always averages to zero.
//
// Inertia. A piston of mass m (balance-forces masses) needs the force m·ẍ, so it takes m·ẍ·dx/dφ from the crank, which at
// a steady speed is ω²·m·x''·x'. It averages to zero over a turn and grows with the square of the speed; in an inline
// four it is a second order against the gas torque's.
//
// The table holds running integrals over the crank angle, so a step gets the mean torque over the angle it covers:
// that is the torque's impulse over the step whatever its length, and at high speed the pulses average out rather than
// alias into the crank speed.
//
// Angles follow kinematics.ts: a cylinder's own position φ = θ − fire is 0 at its firing TDC; the table is over θ.

import type { Engine } from './kinematics.ts';

/** Polytropic exponent of compression and expansion [estimate: 1.3, the usual value for a firing engine's charge]. @source combustion/ripple-pressures */
export const POLYTROPE = 1.3;
/** Atmospheric pressure, bar, as the torque map takes it. @source combustion/standard-atmosphere */
const ATM_BAR = 1.013;
/** Pascals in a bar. @source combustion/numerics */
const PA = 1e5;
/** Table step, crank degrees. */
const STEP = 1;
/** Integration substeps per table step of the burn's pressure. @source combustion/numerics */
const SUB = 10;

/**
 * Wiebe burn x = 1 − exp(−a·((φ − start)/duration)^(m + 1)) [estimate, Heywood's usual a = 5, m = 2: a petrol engine
 * whose burn starts 20° before TDC and lasts 60° has half its charge burnt near 11° after TDC, about where the best
 * timing puts it]. A diesel lights later and burns faster at first [estimate: start 5° before TDC, 50°, m = 1].
 */
export interface WiebeBurn {
  startDeg: number;
  durationDeg: number;
  a: number;
  m: number;
}
/** @source combustion/ripple-burn */
export const PETROL_BURN: WiebeBurn = { startDeg: -20, durationDeg: 60, a: 5, m: 2 };
/** @source combustion/ripple-burn */
export const DIESEL_BURN: WiebeBurn = { startDeg: -5, durationDeg: 50, a: 5, m: 1 };

/** Exhaust back pressure of an engine without a turbine, over atmospheric pressure [estimate: 5 % over]. @source combustion/ripple-pressures */
export const BACK_PRESSURE = 1.05;

/**
 * Running integrals of each part of the crank torque over one engine cycle, N·m·deg at every table step from θ = 0 to
 * θ = cycle (cycle/step + 1 values). Plain arrays, for postMessage.
 */
export interface RippleTable {
  /** Crank degrees per cycle, the engine's (720 for a four-stroke). */
  cycle: number;
  /** Table step, degrees. */
  step: number;
  /** Gas torque of the intake pressure through the loop without a burn, per bar of it. */
  intake: number[];
  /** Gas torque of the exhaust stroke, per bar of back pressure. */
  exhaust: number[];
  /** Gas torque the crankcase's pressure takes back, per bar of it (subtracted). */
  crankcase: number[];
  /** Gas torque of the burn's pressure, per joule of heat released in each cylinder. */
  burn: number[];
  /** The pistons' inertia torque, per (rad/s)² of crank speed. */
  inertia: number[];
}

/** The pressures and the heat of one moment: what turns the table's parts into newton-metres. */
export interface RippleLoad {
  /** Manifold pressure, absolute, bar. */
  intakeBar: number;
  /** Exhaust back pressure, absolute, bar. */
  exhaustBar: number;
  /** Heat released per cylinder per cycle, J. */
  heatJ: number;
  /** Crank speed, rad/s. */
  omega: number;
}

const mod = (a: number, m: number): number => ((a % m) + m) % m;

/** Piston travel from TDC x(φ) and its first two derivatives by the crank angle, m and m/rad. */
function piston(r: number, l: number, phiRad: number): { x: number; dx: number; ddx: number } {
  const s = Math.sin(phiRad);
  const c = Math.cos(phiRad);
  const lam = r / l;
  const k = Math.sqrt(1 - lam * lam * s * s);
  const x = r + l - r * c - l * k;
  const dx = r * s + (r * lam * s * c) / k;
  // The same second derivative as pistonAcceleration in kinematics.ts, with the sign of x rather than of the pin's height.
  const ddx = r * c + (r * lam * (c * c - s * s)) / k + (r * lam * lam * lam * s * s * c * c) / (k * k * k);
  return { x, dx, ddx };
}

/** Burnt share of the charge at the cylinder's own angle φ, degrees from firing TDC (−360…360). @source combustion/ripple-burn */
export function wiebe(burn: WiebeBurn, phiDeg: number): number {
  const u = (phiDeg - burn.startDeg) / burn.durationDeg;
  if (u <= 0) return 0;
  return 1 - Math.exp(-burn.a * Math.min(u, 4) ** (burn.m + 1));
}

/** One cylinder's pressure parts over its own cycle, Pa per unit, at every table step from φ = 0. */
interface CylinderLoop {
  /** Per pascal of intake pressure. */
  intake: Float64Array;
  /** Per pascal of back pressure. */
  exhaust: Float64Array;
  /** Per joule of heat. */
  burn: Float64Array;
}

/** @source combustion/ripple-cycle */
function cylinderLoop(engine: Engine, burn: WiebeBurn): CylinderLoop {
  const spec = engine.spec;
  const r = engine.r / 1000;
  const l = engine.l / 1000;
  const area = (Math.PI / 4) * (spec.bore / 1000) ** 2;
  const clearance = (area * 2 * r) / Math.max(spec.compression - 1, 1);
  const volume = (phiDeg: number): number => clearance + area * piston(r, l, (phiDeg * Math.PI) / 180).x;
  const n = POLYTROPE;
  const steps = engine.cycle / STEP;
  const intake = new Float64Array(steps);
  const exhaust = new Float64Array(steps);
  const burnP = new Float64Array(steps);
  const vMax = volume(180);
  for (let i = 0; i < steps; i++) {
    const phi = i * STEP;
    if (phi < 180 || phi >= 540) intake[i] = (vMax / volume(phi)) ** n;
    else if (phi >= 360) intake[i] = 1;
    else exhaust[i] = 1;
  }
  // The burn's own pressure from BDC before firing (φ = −180) to BDC after it, RK2 on fine substeps, for 1 J of heat.
  const h = STEP / SUB;
  const dpdphi = (phi: number, p: number): number => {
    const v = volume(phi);
    const dv = (volume(phi + 1e-3) - volume(phi - 1e-3)) / 2e-3;
    const dq = (wiebe(burn, phi + 1e-3) - wiebe(burn, phi - 1e-3)) / 2e-3;
    return ((n - 1) / v) * dq - ((n * p) / v) * dv;
  };
  let p = 0;
  for (let phi = -180; phi < 180; phi += STEP) {
    burnP[mod(Math.round(phi / STEP), steps)] = p;
    for (let k = 0; k < SUB; k++) {
      const at = phi + k * h;
      const k1 = dpdphi(at, p);
      const k2 = dpdphi(at + h, p + h * k1);
      p += (h * (k1 + k2)) / 2;
    }
  }
  return { intake, exhaust, burn: burnP };
}

/** Running integral of samples at every table step, N·m·deg (trapezoids over a closed cycle). */
function integrate(values: Float64Array): number[] {
  const out = new Array<number>(values.length + 1);
  out[0] = 0;
  for (let i = 0; i < values.length; i++) out[i + 1] = out[i]! + ((values[i]! + values[(i + 1) % values.length]!) / 2) * STEP;
  return out;
}

/**
 * The torque table of a piston engine, or null for a rotary (its faces have no pistons; stage 18a leaves it out).
 * `reciprocatingKg` is one piston with its pin, rings and the rod's small-end share (massesOf in balance-forces.ts).
 * @source combustion/ripple-cycle
 */
export function rippleTable(engine: Engine, reciprocatingKg: number): RippleTable | null {
  if (engine.isRotary || engine.cycle !== 720) return null;
  const spec = engine.spec;
  const burn = spec.fuel === 'diesel' ? DIESEL_BURN : PETROL_BURN;
  const loop = cylinderLoop(engine, burn);
  const r = engine.r / 1000;
  const l = engine.l / 1000;
  const area = (Math.PI / 4) * (spec.bore / 1000) ** 2;
  const steps = engine.cycle / STEP;
  const parts = { intake: new Float64Array(steps), exhaust: new Float64Array(steps), crankcase: new Float64Array(steps), burn: new Float64Array(steps), inertia: new Float64Array(steps) };
  for (let i = 0; i < steps; i++) {
    const theta = i * STEP;
    for (const cyl of engine.cylinders) {
      const phi = mod(theta - cyl.fire, engine.cycle);
      const j = Math.round(phi / STEP) % steps;
      const k = piston(r, l, (phi * Math.PI) / 180);
      // Virtual work: a force F on the piston gives the crank F·dx/dφ.
      const lever = area * k.dx;
      parts.intake[i]! += lever * loop.intake[j]! * PA;
      parts.exhaust[i]! += lever * loop.exhaust[j]! * PA;
      parts.crankcase[i]! += lever * PA;
      parts.burn[i]! += lever * loop.burn[j]!;
      parts.inertia[i]! -= reciprocatingKg * k.ddx * k.dx;
    }
  }
  return {
    cycle: engine.cycle,
    step: STEP,
    intake: integrate(parts.intake),
    exhaust: integrate(parts.exhaust),
    crankcase: integrate(parts.crankcase),
    burn: integrate(parts.burn),
    inertia: integrate(parts.inertia),
  };
}

/** A running integral at any angle, unwrapped: whole cycles add the integral over one. */
function integralAt(values: number[], cycle: number, step: number, theta: number): number {
  const turns = Math.floor(theta / cycle);
  const x = (theta - turns * cycle) / step;
  const i = Math.min(Math.floor(x), values.length - 2);
  const a = values[i]!;
  return turns * values[values.length - 1]! + a + (values[i + 1]! - a) * (x - i);
}

/** Mean over the cycle of a part, N·m per unit. */
const meanOf = (r: RippleTable, values: number[]): number => values[values.length - 1]! / r.cycle;

/** Mean over [from, to] (degrees, to > from) of a part, N·m per unit. A span of nothing reads the torque at `from`. @source combustion/numerics */
function spanMean(r: RippleTable, values: number[], from: number, to: number): number {
  let a = from;
  let b = to;
  if (b - a < 0.01) {
    a -= 0.005;
    b = a + 0.01;
  }
  return (integralAt(values, r.cycle, r.step, b) - integralAt(values, r.cycle, r.step, a)) / (b - a);
}

/** Mean gas torque of the loop without a burn: the pumping loop's, N·m. */
export function pumpingNm(r: RippleTable, intakeBar: number, exhaustBar: number): number {
  return intakeBar * meanOf(r, r.intake) + exhaustBar * meanOf(r, r.exhaust) - ATM_BAR * meanOf(r, r.crankcase);
}

/**
 * Heat per cylinder per cycle, J, whose burn gives `grossNm`, the gross indicated torque: brake torque plus the torque
 * that motors the engine at this charge (friction and pumping, motoringTorque in torque-map.ts). The compression and
 * expansion of the charge alone give nothing back over a cycle, so the burn pays for all of it; the pumping loop then
 * takes its share through the intake and exhaust strokes, and the net mean is brake torque plus friction.
 */
export function heatFor(r: RippleTable, grossNm: number): number {
  return Math.max(0, grossNm / meanOf(r, r.burn));
}

/**
 * Crank torque over the mean, N·m, averaged over the crank angles [from, to] in degrees (unwrapped or not): the gas
 * parts and the inertia, each less its own mean, so that over a cycle it averages to zero and the map's torque stays
 * the mean.
 */
export function rippleTorque(r: RippleTable, from: number, to: number, load: RippleLoad): number {
  return (
    load.intakeBar * overMean(r, r.intake, from, to) +
    load.exhaustBar * overMean(r, r.exhaust, from, to) -
    ATM_BAR * overMean(r, r.crankcase, from, to) +
    load.heatJ * overMean(r, r.burn, from, to) +
    load.omega * load.omega * overMean(r, r.inertia, from, to)
  );
}

/** A part's mean over [from, to] less its mean over the cycle, N·m per unit (no closure: it runs every step). */
const overMean = (r: RippleTable, values: number[], from: number, to: number): number => spanMean(r, values, from, to) - meanOf(r, values);

/**
 * The whole crank torque over one cycle, N·m, `samples` points from θ = 0: the mean `meanNm` plus the ripple of a burn
 * that gives it, with `motoringNm` the torque that turns the engine unfired at this charge. For the tests and the charts;
 * LoadedCrank asks rippleTorque step by step instead.
 */
export function cycleTorque(r: RippleTable, meanNm: number, motoringNm: number, intakeBar: number, exhaustBar: number, omega: number, samples = r.cycle): number[] {
  const load: RippleLoad = { intakeBar, exhaustBar, heatJ: heatFor(r, meanNm + motoringNm), omega };
  const span = r.cycle / samples;
  return Array.from({ length: samples }, (_, i) => meanNm + rippleTorque(r, i * span, (i + 1) * span, load));
}

/** Back pressure, absolute bar: a little over atmospheric, or what the turbine needs to give the boost [estimate]. @source combustion/ripple-pressures */
export const exhaustBarFor = (intakeBar: number, turbo: boolean): number => Math.max(BACK_PRESSURE * ATM_BAR, turbo ? intakeBar : 0);
