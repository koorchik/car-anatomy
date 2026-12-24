// Crank torque over the engine cycle (gearboxes plan, stage 18a): what the cylinders' gas and the pistons' inertia do to
// the crank between one firing and the next, for a dual-mass flywheel and gear rattle to work on. Pure, as the rest of
// src/engine: the table is plain data built once on the main thread and sent with the torque map to the worklet.
//
// Gas. The pressure comes from the cylinder model (pressure-table.ts), fired and unfired, at a few speeds and charges. The
// table holds the crank torque of the unfired cylinders, and of what the fire adds to it, summed over the cylinders with
// their firing angles. The fire's part is kept per newton-metre of its own mean, for how much of it there is comes from
// the map: its gross indicated torque, the brake torque plus what it takes to motor the engine at this charge (friction
// and pumping). The unfired cycle already pumps, so the fire does not pay for the pumping twice. Between the points of the
// grid both parts go in a straight line in speed and charge. The map stays the one source of the mean, and what this adds
// always averages to zero.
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
// This file runs in the audio thread: of pressure-table.ts it may import only types.

import { type BarAbsolute, type CrankDegrees, type CrankNm, type CrankRadPerS, type Kilograms, PA_PER_BAR } from '../shared/units.ts';
import { mod, type Engine } from './kinematics.ts';
import type { PressureTable } from './pressure-table.ts';

/** Atmospheric pressure, bar, as the torque map takes it. @source combustion/standard-atmosphere */
const ATM_BAR = 1.013;

/** Exhaust back pressure of an engine without a turbine, over atmospheric pressure [estimate: 5 % over]. @source combustion/ripple-pressures */
export const BACK_PRESSURE = 1.05;

/**
 * Running integrals of each part of the crank torque over one engine cycle, N·m·deg at every table step from θ = 0 to
 * θ = cycle (cycle/step + 1 values). Plain arrays, for postMessage.
 */
export interface RippleTable {
  /** Crank degrees per cycle, the engine's (720 for a four-stroke). */
  cycle: CrankDegrees;
  /** Table step, degrees. */
  step: CrankDegrees;
  /** The grid: crank speeds, rad/s, the charges of `burn` and the air of `unfired`, both over a full atmosphere's. Ascending. */
  omega: CrankRadPerS[];
  charge: number[];
  air: number[];
  /** Gas torque of the unfired cylinders, for speed i and air j at i · air.length + j. */
  unfired: number[][];
  /** What the fire adds to it, over its own mean, for speed i and charge j at i · charge.length + j. */
  burn: number[][];
  /** The pistons' inertia torque, per (rad/s)² of crank speed. */
  inertia: number[];
}

/** One moment of the engine: what turns the table's parts into newton-metres. */
export interface RippleLoad {
  /** The trapped charge over a full one at atmospheric pressure, and the air in the cylinders by the same measure: a petrol engine's are one, a diesel's charge is its fuel. */
  charge: number;
  air: number;
  /** Mean torque the fire gives, N·m: none with the fuel off. */
  burnNm: CrankNm;
  /** Crank speed, rad/s. */
  omega: CrankRadPerS;
}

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

/** Running integral of samples at every table step, N·m·deg (trapezoids over a closed cycle). */
function integrate(values: Float64Array, step: number): number[] {
  const out = new Array<number>(values.length + 1);
  out[0] = 0;
  for (let i = 0; i < values.length; i++) out[i + 1] = out[i]! + ((values[i]! + values[(i + 1) % values.length]!) / 2) * step;
  return out;
}

/**
 * The torque table of a piston engine, or null without pressures: a rotary's faces have no pistons (stage 18a leaves it
 * out). `reciprocatingKg` is one piston with its pin, rings and the rod's small-end share (massesOf in balance-forces.ts).
 * @source combustion/ripple-cycle
 */
export function rippleTable(engine: Engine, reciprocatingKg: Kilograms, pressures: PressureTable | null): RippleTable | null {
  if (!pressures) return null;
  const { step } = pressures;
  const steps = Math.round(engine.cycle / step);
  const area = (Math.PI / 4) * (engine.spec.bore / 1000) ** 2;
  const travel = Array.from({ length: steps }, (_, j) => piston(engine.r / 1000, engine.l / 1000, (j * step * Math.PI) / 180));
  // Virtual work: a force F on the piston gives the crank F·dx/dφ.
  const crank = (force: (j: number) => number): Float64Array => {
    const out = new Float64Array(steps);
    for (const cyl of engine.cylinders) {
      for (let i = 0; i < steps; i++) {
        const j = Math.round(mod(i * step - cyl.fire, engine.cycle) / step) % steps;
        out[i]! += force(j) * travel[j]!.dx;
      }
    }
    return out;
  };
  const { charge, air, fired, unfired } = pressures;
  const diesel = engine.spec.fuel === 'diesel';
  const burn = fired.map((p, at) => {
    const breath = air.indexOf(airOf(charge[at % charge.length]!, diesel));
    const p0 = unfired[Math.floor(at / charge.length) * air.length + breath]!;
    const whole = integrate(crank((j) => (p[j]! - p0[j]!) * area), step);
    const mean = whole[steps]! / engine.cycle;
    return whole.map((v) => v / mean);
  });
  return {
    cycle: engine.cycle,
    step,
    omega: pressures.rpm.map((n) => (n * Math.PI) / 30) as CrankRadPerS[],
    charge: [...charge],
    air: [...air],
    unfired: unfired.map((p) => integrate(crank((j) => (p[j]! - ATM_BAR * PA_PER_BAR) * area), step)),
    burn,
    inertia: integrate(crank((j) => -reciprocatingKg * travel[j]!.ddx), step),
  };
}

/** The air of a charge, over the atmosphere's: a diesel has no throttle, so its air never falls below a full charge. */
export const airOf = (charge: number, diesel: boolean): number => (diesel ? Math.max(1, charge) : charge);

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

/** A part's mean over [from, to] less its mean over the cycle, N·m per unit (no closure: it runs every step). */
const overMean = (r: RippleTable, values: number[], from: number, to: number): number => spanMean(r, values, from, to) - meanOf(r, values);

/** Index of the grid's interval that holds x, and in `place` how far along it x lies: the ends of the grid hold beyond it. */
const place = { share: 0 };
function interval(grid: number[], x: number): number {
  const last = grid.length - 1;
  place.share = 0;
  if (last === 0) return 0;
  let i = 0;
  while (i < last - 1 && x > grid[i + 1]!) i++;
  place.share = Math.min(1, Math.max(0, (x - grid[i]!) / (grid[i + 1]! - grid[i]!)));
  return i;
}

/** Between four rows of the grid: over their own means, averaged over [from, to]. */
function between(r: RippleTable, rows: number[][], columns: number[], x: number, omega: number, from: number, to: number): number {
  const j = interval(columns, x);
  // Pressures without fire go as the air does, so the line holds on below the grid, down to an empty manifold.
  const across = rows === r.unfired && columns.length > 1 && x < columns[0]! ? (x - columns[0]!) / (columns[1]! - columns[0]!) : place.share;
  const i = interval(r.omega, omega);
  const along = place.share;
  let sum = 0;
  for (let a = 0; a < 2; a++) {
    const w = a === 0 ? 1 - along : along;
    if (w === 0) continue;
    for (let b = 0; b < 2; b++) {
      const share = w * (b === 0 ? 1 - across : across);
      if (share !== 0) sum += share * overMean(r, rows[(i + a) * columns.length + j + b]!, from, to);
    }
  }
  return sum;
}

/**
 * Crank torque over the mean, N·m, averaged over the crank angles [from, to] in degrees (unwrapped or not): the gas
 * parts and the inertia, each less its own mean, so that over a cycle it averages to zero and the map's torque stays
 * the mean.
 */
export function rippleTorque(r: RippleTable, from: CrankDegrees, to: CrankDegrees, load: RippleLoad): CrankNm {
  const { omega } = load;
  const gas = between(r, r.unfired, r.air, load.air, omega, from, to);
  const fire = load.burnNm > 0 ? load.burnNm * between(r, r.burn, r.charge, load.charge, omega, from, to) : 0;
  return (gas + fire + omega * omega * overMean(r, r.inertia, from, to)) as CrankNm;
}

/**
 * The whole crank torque over one cycle, N·m, `samples` points from θ = 0: the mean `meanNm` plus the ripple of a fire
 * that gives it, with `motoringNm` the torque that turns the engine unfired at this charge. For the tests and the charts;
 * LoadedCrank asks rippleTorque step by step instead.
 */
export function cycleTorque(r: RippleTable, meanNm: CrankNm, motoringNm: CrankNm, charge: number, air: number, omega: CrankRadPerS, samples: number = r.cycle): CrankNm[] {
  const load: RippleLoad = { charge, air, burnNm: Math.max(0, meanNm + motoringNm) as CrankNm, omega };
  const span = r.cycle / samples;
  return Array.from({ length: samples }, (_, i) => meanNm + rippleTorque(r, (i * span) as CrankDegrees, ((i + 1) * span) as CrankDegrees, load)) as CrankNm[];
}

/**
 * Back pressure, absolute bar: a little over atmospheric, or what the turbine needs to give the boost. `ratio` is that over
 * the intake's, from the performance model; without one the two are taken alike [estimate].
 * @source combustion/ripple-pressures
 */
export const exhaustBarFor = (intakeBar: BarAbsolute, turbo: boolean, ratio = 1): BarAbsolute => Math.max(BACK_PRESSURE * ATM_BAR, turbo ? ratio * intakeBar : 0) as BarAbsolute;
