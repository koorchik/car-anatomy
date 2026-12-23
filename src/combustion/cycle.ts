// One cylinder's four-stroke cycle by crank angle, in two zones with one pressure: the fresh charge and the burnt gas
// behind the flame. While the valves are shut each step solves the first law of both zones together with V_u + V_b = V(φ);
// from exhaust opening to inlet closing the gas is one mixture that flows through the valves. The cycle runs from inlet
// closing to inlet closing, again and again until the charge it ends with is the one it began with.
//
// Formulas, sources and the status of every constant: docs/in-cylinder-model.md.
//
// The masses of a zone are plain numbers here, as everything inside the formulas; the record carries the units.

import {
  RAD_PER_DEG,
  type CrankDegrees, type CrankRpm, type CubicMetres, type Joules, type KelvinAbsolute, type Kilograms, type Metres, type MetresPerS, type NewtonMetres, type Newtons, type Pascals,
} from '../shared/units.ts';
import { burnOutTime, COMBUSTION_EFFICIENCY, feltTurbulence, KERNEL_M, laminarSpeed, releasedShare, turbulence } from './burn.ts';
import { chamberOf, farthestWall, pistonTravel, RAY_COUNT, volumeAt, wallDistances, type Chamber } from './chamber.ts';
import type { ChargeState, Cylinder, Operating } from './cylinder.ts';
import { burntMakeup, newTiedHeat, tiedHeat, type BurntMakeup } from './dissociation.ts';
import { flameHolding, newFlame, raySolidAngle } from './flame.ts';
import { burntGas, enthalpy, freshMixture, gamma, heatCapacity, internalEnergy, type Gas } from './gas.ts';
import { COMBUSTION_SPEED, MOTORED_EXPONENT, SWIRL_CLOSED, SWIRL_OPEN, WALL_K, woschni } from './heat-loss.ts';
import { liftShare, openArea, orificeFlow } from './valve-flow.ts';

/** Mean pressures are work over the swept volume. */
export interface CycleSums {
  /** Of the compression and expansion strokes. */
  grossPressure: Pascals;
  /** Of the whole cycle. */
  netPressure: Pascals;
  /** What the exhaust and intake strokes cost: gross − net. */
  pumpingPressure: Pascals;
  netWork: Joules;
  /** Net work over the fuel's heating value. */
  efficiency: number;
  peakPressure: Pascals;
  peakAngle: CrankDegrees;
  /** Where a tenth, a half and nine tenths of the charge have burnt; null when that much never does. */
  ca10: CrankDegrees | null;
  ca50: CrankDegrees | null;
  ca90: CrankDegrees | null;
  /** Mean of the gas that leaves through the exhaust valves. */
  exhaustTemperature: KelvinAbsolute;
  /** Heat the fire released into the gas, and what the walls took from it while the valves were shut. */
  heatReleased: Joules;
  wallLoss: Joules;
  /** wallLoss over heatReleased; 0 without fire. */
  wallShare: number;
  /** Everything in the cylinder at inlet closing, and its air and fuel. */
  charge: Kilograms;
  air: Kilograms;
  fuel: Kilograms;
  /** Share of the charge left over from the cycle before. */
  residual: number;
  /** Share of the charge that burnt before the exhaust opened. */
  burnt: number;
  /** The charge the cycle leaves at the next inlet closing: where another run may start (runCycle's from). */
  next: ChargeState;
  /** What the first law of the shut part misses, over the heat released: the step's own error. */
  energyError: number;
  /** Cycles run until the charge settled. */
  cycles: number;
}

/**
 * A cycle by crank angle. Sample i is at i·step degrees after firing TDC, up to 720; the compression before the fire is at
 * the end, 540 to 720. The arrays are plain numbers in the units named here.
 */
export interface CycleRecord {
  readonly samples: number;
  readonly step: CrankDegrees;
  cylinder: Cylinder;
  operating: Operating;
  /** Pa */
  readonly pressure: Float64Array;
  /** m³ */
  readonly volume: Float64Array;
  /** K. While there is no flame both are the temperature of the one gas. */
  readonly freshTemperature: Float64Array;
  readonly burntTemperature: Float64Array;
  /** Share of the charge the flame has burnt: 0 from inlet closing to the spark, its last value while gas is exchanged. */
  readonly burnt: Float64Array;
  /** Mass in the cylinder, kg, and the share of it that is fresh, unburnt charge. */
  readonly mass: Float64Array;
  readonly fresh: Float64Array;
  /** m; 0 without a flame, and out to the farthest corner of the cylinder once all has burnt. */
  readonly flameRadius: Float64Array;
  /** m */
  readonly intakeLift: Float64Array;
  readonly exhaustLift: Float64Array;
  /** kg/s, positive into the cylinder at the intake and out of it at the exhaust. */
  readonly intakeFlow: Float64Array;
  readonly exhaustFlow: Float64Array;
  sums: CycleSums;
}

export const CYCLE_DEG = 720;
/** Step of the gas exchange, crank degrees, whatever the step of the record. */
const EXCHANGE_DEG = 0.125;
const MOST_CYCLES = 8;
/** Hotter and dirtier than drawn in: where the first cycle starts when nothing better is given. */
const FIRST_WARMING_K = 25;
const FIRST_RESIDUAL = 0.05;
const FIRST_EXHAUST_K = 1100;
/** Below this share of the charge the fresh zone counts as gone. */
const GONE = 1e-6;

/** Samples of a cycle for a step: a whole number for each stroke. */
export const samplesFor = (step: CrankDegrees): number => 4 * Math.max(1, Math.round(180 / step));

export function newRecord(cylinder: Cylinder, operating: Operating): CycleRecord {
  const samples = samplesFor(operating.step ?? (0.5 as CrankDegrees));
  const array = (): Float64Array => new Float64Array(samples);
  return {
    samples,
    step: (CYCLE_DEG / samples) as CrankDegrees,
    cylinder,
    operating,
    pressure: array(),
    volume: array(),
    freshTemperature: array(),
    burntTemperature: array(),
    burnt: array(),
    mass: array(),
    fresh: array(),
    flameRadius: array(),
    intakeLift: array(),
    exhaustLift: array(),
    intakeFlow: array(),
    exhaustFlow: array(),
    sums: {
      grossPressure: 0 as Pascals, netPressure: 0 as Pascals, pumpingPressure: 0 as Pascals, netWork: 0 as Joules, efficiency: 0,
      peakPressure: 0 as Pascals, peakAngle: 0 as CrankDegrees, ca10: null, ca50: null, ca90: null, exhaustTemperature: 0 as KelvinAbsolute,
      heatReleased: 0 as Joules, wallLoss: 0 as Joules, wallShare: 0, charge: 0 as Kilograms, air: 0 as Kilograms, fuel: 0 as Kilograms,
      residual: 0, burnt: 0, next: { pressure: 0 as Pascals, temperature: 0 as KelvinAbsolute, residual: 0 }, energyError: 0, cycles: 0,
    },
  };
}

/** What stays the same through all the cycles of a run. */
interface Setup {
  cylinder: Cylinder;
  operating: Operating;
  chamber: Chamber;
  record: CycleRecord;
  /** The piston's way from TDC at every sample, m. */
  travel: Float64Array;
  speed: MetresPerS;
  /** Seconds in a degree. */
  perDegree: number;
  fresh: Gas;
  burnt: Gas;
  makeup: BurntMakeup;
  fuelPerAir: number;
  /** Heat the fire gives per kilogram of fresh mixture. */
  mixtureHeat: number;
  fire: boolean;
  spark: number;
  /** Steps from firing TDC, the first after inlet closing (negative) and the last before exhaust opening. */
  shut: number;
  opens: number;
}

/** The gas and the running sums, handed from one part of the cycle to the other. SI units. */
interface GasState {
  p: number;
  t: number;
  /** Masses of the fresh and the burnt gas. */
  fresh: number;
  burnt: number;
  /** Mean exhaust temperature of the last gas exchange: what flows back in through the exhaust valves. */
  exhaustK: number;
}

const interpolate = (level: number, x0: number, x1: number, phi: number, step: number): number => phi + (step * (level - x0)) / (x1 - x0);

/** The zones' rates for one step, solved together; a scratch that lives as long as the module. */
const rate = { p: 0, fresh: 0, burnt: 0 };
const tied = newTiedHeat();
const walls = new Float64Array(RAY_COUNT);
const flame = newFlame();

/**
 * Changes of pressure and both temperatures over a step, by the first law of each zone at the shared pressure:
 *   m_u·cp_u·dT_u = V_u·dp + Q_u
 *   m_b·(cp_b + ∂e/∂T)·dT_b = (V_b − m_b·∂e/∂p)·dp + Q_b + dm·(h_u + q − h_b − e)
 * and d(V_u + V_b) = dV with V = m·R·T/p. e is the heat tied up in dissociated gas.
 */
function zoneRates(s: Setup, f: number, p: number, tu: number, tb: number, mu: number, mb: number, dV: number, dm: number, qu: number, qb: number): void {
  const fresh = s.fresh;
  const rb = s.burnt.r;
  const ru = (1 - f) * fresh.r + f * rb;
  // d(V)/dp of the zones and the volume their heat and mass make at a constant pressure.
  let give = 0;
  let made = 0;
  let cpu = 0;
  if (mu > 0) {
    const vu = (mu * ru * tu) / p;
    cpu = (1 - f) * heatCapacity(fresh, tu) + f * heatCapacity(s.burnt, tu);
    give += (vu * ru) / (p * cpu) - vu / p;
    made += (ru / (p * cpu)) * qu - ((ru * tu) / p) * dm;
  }
  let cpb = 0;
  let push = 0;
  let heat = 0;
  if (mb > 0) {
    const vb = (mb * rb * tb) / p;
    tiedHeat(s.makeup, tb, p, tied);
    cpb = heatCapacity(s.burnt, tb) + tied.perKelvin;
    push = vb - mb * tied.perPascal;
    heat = qb;
    if (dm > 0) heat += dm * ((1 - f) * enthalpy(fresh, tu) + f * enthalpy(s.burnt, tu) + (1 - f) * s.mixtureHeat - enthalpy(s.burnt, tb) - tied.heat);
    give += (push * rb) / (p * cpb) - vb / p;
    made += (rb / (p * cpb)) * heat + ((rb * tb) / p) * dm;
  }
  const dp = (dV - made) / give;
  rate.p = dp;
  rate.fresh = mu > 0 ? (((ru * tu) / p) * dp + qu / mu) / cpu : 0;
  rate.burnt = mb > 0 ? (push * dp + heat) / (mb * cpb) : 0;
}

/** What a step of the shut part does not change: masses in kg, SI units. */
interface ShutShape {
  mass: number;
  residual: number;
  /** Gas constant of the fresh zone. */
  ru: number;
  /** Volume and pressure at inlet closing, and Woschni's V_d·T/(p·V) there. */
  v0: number;
  p0: number;
  reference: number;
}

/** What the flame and the walls do in a step: masses the front swallows and that burn, heat into each zone, J. */
const drive = { entrains: 0, burns: 0, freshHeat: 0, burntHeat: 0, radius: 0 };

/**
 * Fills drive with a whole step's worth, at the rates of the state given: the step's start or its middle. waiting is what
 * the front had swallowed and not burnt at the step's start, burning the seconds of the step after the spark.
 */
function driveStep(
  s: Setup, shape: ShutShape, travel: Metres, v: number, p: number, tu: number, tb: number, mu: number, mb: number,
  entrained: number, waiting: number, near: number, burning: number, dt: number,
): void {
  const { chamber } = s;
  const { mass, residual, ru, v0, p0 } = shape;
  const burntVolume = (mb * s.burnt.r * tb) / p;
  drive.entrains = 0;
  drive.burns = 0;
  drive.radius = near;
  if (burning > 0) {
    const density = p / (ru * tu);
    const laminar = laminarSpeed(s.operating.lambda, tu, p, residual);
    const u = turbulence(s.speed, s.cylinder.compression, (density * v0) / mass);
    wallDistances(chamber, travel, walls);
    const holds = Math.min(burntVolume + (entrained - mb) / density, v) as CubicMetres;
    flameHolding(walls, raySolidAngle(walls, v as CubicMetres), holds, near as Metres, flame);
    drive.radius = flame.radius;
    const left = Math.max(0, mass - entrained);
    const behind = Math.min(density * flame.front * laminar * burning, left);
    const swallowed = Math.min(density * flame.front * feltTurbulence(u, flame.radius) * burning, left - behind);
    // The swallowed gas burns out as d(waiting)/dt = inflow − waiting/τ, solved exactly for a steady inflow.
    const x = burning / burnOutTime(laminar, u, density);
    const gone = -Math.expm1(-x);
    drive.entrains = behind + swallowed;
    drive.burns = Math.min(behind + waiting * gone + swallowed * (1 - gone / x), mu);
  }

  // Heat to the walls, split between the zones by the wall each touches and how much hotter than it each is.
  const mean = (mu * tu + mb * tb) / mass;
  const motored = p0 * (v0 / v) ** MOTORED_EXPONENT;
  const swirl = SWIRL_CLOSED * s.speed + (mb > 0 ? COMBUSTION_SPEED * shape.reference * Math.max(0, p - motored) : 0);
  const area = chamber.crown + (Math.PI * s.cylinder.bore * v) / chamber.area;
  const q = -woschni(s.cylinder.bore, p, mean, swirl as MetresPerS) * area * (mean - WALL_K) * dt;
  const wet = mb > 0 ? Math.min(1, burntVolume / v) ** (2 / 3) : 0;
  const hotB = wet * Math.max(0, tb - WALL_K);
  const hotU = (1 - wet) * Math.max(1, tu - WALL_K);
  drive.burntHeat = mb > 0 ? (q * hotB) / (hotB + hotU) : 0;
  drive.freshHeat = q - drive.burntHeat;
}

/** Temperature of gas burnt at a constant pressure, its dissociation included: what the kernel starts with. */
function flameTemperature(s: Setup, f: number, p: number, tu: number): number {
  const target = (1 - f) * (enthalpy(s.fresh, tu) + s.mixtureHeat) + f * enthalpy(s.burnt, tu);
  let t = 2500;
  for (let i = 0; i < 20; i++) {
    tiedHeat(s.makeup, t, p, tied);
    const dt = (target - enthalpy(s.burnt, t) - tied.heat) / (heatCapacity(s.burnt, t) + tied.perKelvin);
    t += dt;
    if (Math.abs(dt) < 0.01) break;
  }
  return t;
}

/** From inlet closing to exhaust opening: compression, flame and expansion. Writes the record and leaves the gas in g. */
function shutPart(s: Setup, g: GasState): void {
  const { chamber, record: r } = s;
  const { samples: n, step, sums } = r;
  const dt = step * s.perDegree;
  const mass = g.fresh + g.burnt;
  const f = g.burnt / mass;
  const rb = s.burnt.r;
  const ru = (1 - f) * s.fresh.r + f * rb;
  const at = (k: number): number => ((k % n) + n) % n;

  const p0 = g.p;
  const t0 = g.t;
  const v0 = r.volume[at(s.shut)]!;
  const uFresh = (t: number): number => (1 - f) * internalEnergy(s.fresh, t) + f * internalEnergy(s.burnt, t);
  const startEnergy = mass * uFresh(t0);

  let p = p0;
  let tu = t0;
  let tb = 0;
  let mu = mass;
  let mb = 0;
  let entrained = 0;
  let radius = 0;
  let lit = false;
  let work = 0;
  let gross = 0;
  let lost = 0;
  let released = 0;
  sums.ca10 = sums.ca50 = sums.ca90 = null;

  const write = (k: number): void => {
    const i = at(k);
    r.pressure[i] = p;
    r.freshTemperature[i] = tu;
    r.burntTemperature[i] = lit ? tb : tu;
    r.burnt[i] = mb / mass;
    r.mass[i] = mass;
    r.fresh[i] = ((1 - f) * mu) / mass;
    r.flameRadius[i] = lit && mu === 0 ? farthestWall(chamber, s.travel[i]! as Metres) : radius;
    r.intakeFlow[i] = 0;
    r.exhaustFlow[i] = 0;
  };
  write(s.shut);

  const shape: ShutShape = { mass, residual: f, ru, v0, p0, reference: (chamber.swept * t0) / (p0 * v0) };

  for (let k = s.shut; k < s.opens; k++) {
    const phi = k * step;
    const v = r.volume[at(k)]!;
    const v2 = r.volume[at(k + 1)]!;
    // Where the spark falls inside a step only the rest of the step burns, so work is smooth in the spark.
    const part = Math.min(1, (phi + step - s.spark) / step);
    const burning = s.fire && part > 0 && mu > GONE * mass ? dt * part : 0;
    if (burning > 0 && !lit) {
      lit = true;
      entrained = Math.min((p / (ru * tu)) * (4 / 3) * Math.PI * KERNEL_M ** 3, mass);
      mb = entrained / 2;
      mu = mass - mb;
      tb = flameTemperature(s, f, p, tu);
      radius = KERNEL_M;
      released += mb * (1 - f) * s.mixtureHeat;
      p = (mu * ru * tu + mb * rb * tb) / v;
    }

    // Midpoint rule: half a step to find the slopes in its middle, the flame's among them, then the whole step with them.
    const dV = v2 - v;
    const waiting = entrained - mb;
    driveStep(s, shape, s.travel[at(k)]! as Metres, v, p, tu, tb, mu, mb, entrained, waiting, radius, burning, dt);
    if (burning > 0) {
      radius = Math.max(radius, drive.radius);
      r.flameRadius[at(k)] = radius;
    }
    zoneRates(s, f, p, tu, tb, mu, mb, dV, drive.burns, drive.freshHeat, drive.burntHeat);
    const middle = (phi + step / 2) as CrankDegrees;
    const p1 = p + rate.p / 2;
    const tu1 = tu + rate.fresh / 2;
    const tb1 = tb + rate.burnt / 2;
    const mu1 = mu > 0 ? mu - drive.burns / 2 : 0;
    const mb1 = mb > 0 ? mb + drive.burns / 2 : 0;
    driveStep(s, shape, pistonTravel(chamber, middle), volumeAt(chamber, middle), p1, tu1, tb1, mu1, mb1, entrained + drive.entrains / 2, waiting, drive.radius, burning, dt);
    const dm = Math.min(drive.burns, mu);
    zoneRates(s, f, p1, tu1, tb1, mu1, mb1, dV, dm, drive.freshHeat, drive.burntHeat);
    entrained = Math.min(entrained + drive.entrains, mass);
    tu += rate.fresh;
    tb += rate.burnt;
    const x0 = mb / mass;
    mu -= dm;
    mb += dm;
    if (lit && mu < GONE * mass) {
      mb = mass;
      mu = 0;
    }
    const p2 = (mu * ru * tu + mb * rb * tb) / v2;
    const w = ((p + p2) / 2) * dV;
    work += w;
    if (phi >= -180 && phi < 180) gross += w;
    p = p2;
    lost -= drive.freshHeat + drive.burntHeat;
    released += dm * (1 - f) * s.mixtureHeat;
    const x1 = mb / mass;
    if (x0 < 0.1 && x1 >= 0.1) sums.ca10 = interpolate(0.1, x0, x1, phi, step) as CrankDegrees;
    if (x0 < 0.5 && x1 >= 0.5) sums.ca50 = interpolate(0.5, x0, x1, phi, step) as CrankDegrees;
    if (x0 < 0.9 && x1 >= 0.9) sums.ca90 = interpolate(0.9, x0, x1, phi, step) as CrankDegrees;
    write(k + 1);
  }

  if (mb > 0) tiedHeat(s.makeup, tb, p, tied);
  const endEnergy = mu * uFresh(tu) + (mb > 0 ? mb * (internalEnergy(s.burnt, tb) + tied.heat) : 0);
  sums.energyError = (released - work - lost - (endEnergy - startEnergy)) / (released || mass * 718 * t0);
  sums.heatReleased = released as Joules;
  sums.wallLoss = lost as Joules;
  sums.wallShare = released > 0 ? lost / released : 0;
  sums.burnt = mb / mass;
  sums.netWork = work as Joules;
  sums.grossPressure = (gross / chamber.swept) as Pascals;

  // The zones become one mixture of the same energy in the same volume.
  g.fresh = (1 - f) * mu;
  g.burnt = mass - g.fresh;
  let t = (mu * tu + mb * tb) / mass;
  for (let i = 0; i < 3; i++) {
    const energy = g.fresh * internalEnergy(s.fresh, t) + g.burnt * internalEnergy(s.burnt, t);
    t += (endEnergy - energy) / (g.fresh * (heatCapacity(s.fresh, t) - s.fresh.r) + g.burnt * (heatCapacity(s.burnt, t) - rb));
  }
  g.t = t;
  g.p = ((g.fresh * s.fresh.r + g.burnt * rb) * t) / r.volume[at(s.opens)]!;
}

/** From exhaust opening to inlet closing: one gas that flows out and in through the valves, both ways. */
function openPart(s: Setup, g: GasState): void {
  const { chamber, cylinder, operating: o, record: r } = s;
  const { samples: n, step, sums } = r;
  const { intake, exhaust } = cylinder;
  const rf = s.fresh.r;
  const rb = s.burnt.r;
  const parts = Math.max(1, Math.ceil(step / EXCHANGE_DEG));
  const ds = step / parts;
  const dt = ds * s.perDegree;
  const bore = cylinder.bore;
  const pIn = o.intakePressure;
  const pEx = o.exhaustPressure;
  const tIn = o.intakeTemperature;
  const hIn = enthalpy(s.fresh, tIn);
  const gammaIn = gamma(s.fresh, tIn);
  const tEx = g.exhaustK;
  const hEx = enthalpy(s.burnt, tEx);
  const gammaEx = gamma(s.burnt, tEx);
  const swirl = (SWIRL_OPEN * s.speed) as MetresPerS;
  const last = sums.burnt;

  let { p, t, fresh: mf, burnt: mb } = g;
  // Gas pushed back into the intake port: the first to come in again, as warm as it went.
  let portFresh = 0;
  let portBurnt = 0;
  let portHeat = 0;
  let left = 0;
  let leftHeat = 0;
  let work = 0;
  let gross = 0;

  for (let k = s.opens; k < s.shut + n; k++) {
    const v0 = r.volume[k % n]!;
    let v = v0;
    let inflow = 0;
    let outflow = 0;
    const pStart = p;
    for (let j = 0; j < parts; j++) {
      const phi = k * step + (j + 0.5) * ds;
      const vEnd = j === parts - 1 ? r.volume[(k + 1) % n]! : volumeAt(chamber, (k * step + (j + 1) * ds) as CrankDegrees);
      const dV = vEnd - v;
      const m = mf + mb;
      const gas = (mf * rf + mb * rb) / m;
      const cv = (mf * (heatCapacity(s.fresh, t) - rf) + mb * (heatCapacity(s.burnt, t) - rb)) / m;
      const g1 = 1 + gas / cv;
      const ai = openArea(intake, liftShare(intake, phi as CrankDegrees));
      const ae = openArea(exhaust, liftShare(exhaust, phi as CrankDegrees));
      let dFresh = 0;
      let dBurnt = 0;
      let heat = 0;
      // A step never lets through more than levels the pressures and follows the piston.
      const drawn = Math.max(0, dV) / v;
      const pushed = Math.max(0, -dV) / v;
      if (ai > 0) {
        if (pIn >= p) {
          let dm = Math.min(orificeFlow(ai, pIn, tIn, rf, gammaIn, p) * dt, (v / (rf * tIn)) * ((pIn - p) / gammaIn + p * drawn));
          inflow += dm;
          const port = portFresh + portBurnt;
          if (port > 0) {
            const tPort = portHeat / port;
            const share = Math.min(1, dm / port);
            const back = share * portFresh;
            const old = share * portBurnt;
            heat += back * (enthalpy(s.fresh, tPort) - internalEnergy(s.fresh, t)) + old * (enthalpy(s.burnt, tPort) - internalEnergy(s.burnt, t));
            dFresh += back;
            dBurnt += old;
            portFresh -= back;
            portBurnt -= old;
            portHeat *= 1 - share;
            dm -= share * port;
          }
          if (dm > 0) {
            heat += dm * (hIn - internalEnergy(s.fresh, t));
            dFresh += dm;
          }
        } else {
          const dm = Math.min(orificeFlow(ai, p, t, gas, g1, pIn) * dt, m * ((p - pIn) / (g1 * p) + pushed));
          inflow -= dm;
          heat -= dm * gas * t;
          dFresh -= (dm * mf) / m;
          dBurnt -= (dm * mb) / m;
          portFresh += (dm * mf) / m;
          portBurnt += (dm * mb) / m;
          portHeat += dm * t;
        }
      }
      if (ae > 0) {
        if (p >= pEx) {
          const dm = Math.min(orificeFlow(ae, p, t, gas, g1, pEx) * dt, m * ((p - pEx) / (g1 * p) + pushed));
          outflow += dm;
          heat -= dm * gas * t;
          dFresh -= (dm * mf) / m;
          dBurnt -= (dm * mb) / m;
          left += dm;
          leftHeat += dm * t;
        } else {
          const dm = Math.min(orificeFlow(ae, pEx, tEx, rb, gammaEx, p) * dt, (v / (rb * tEx)) * ((pEx - p) / gammaEx + p * drawn));
          outflow -= dm;
          heat += dm * (hEx - internalEnergy(s.burnt, t));
          dBurnt += dm;
        }
      }
      const area = chamber.crown + (Math.PI * bore * v) / chamber.area;
      heat -= woschni(bore, p, t, swirl) * area * (t - WALL_K) * dt;
      mf = Math.max(0, mf + dFresh);
      mb = Math.max(0, mb + dBurnt);
      t += (heat - p * dV) / ((mf + mb) * cv);
      p = ((mf * rf + mb * rb) * t) / vEnd;
      v = vEnd;
    }
    const w = ((pStart + p) / 2) * (v - v0);
    work += w;
    if (k * step < 180 || k * step >= 540) gross += w;
    const i = (k + 1) % n;
    r.pressure[i] = p;
    r.freshTemperature[i] = t;
    r.burntTemperature[i] = t;
    r.burnt[i] = last;
    r.mass[i] = mf + mb;
    r.fresh[i] = mf / (mf + mb);
    r.flameRadius[i] = 0;
    r.intakeFlow[i] = inflow / (step * s.perDegree);
    r.exhaustFlow[i] = outflow / (step * s.perDegree);
  }
  // The first sample of the next cycle: nothing of it has burnt yet.
  r.burnt[(s.shut + n) % n] = 0;
  g.p = p;
  g.t = t;
  g.fresh = mf;
  g.burnt = mb;
  if (left > 0) g.exhaustK = leftHeat / left;
  sums.netWork = (sums.netWork + work) as Joules;
  sums.grossPressure = (sums.grossPressure + gross / chamber.swept) as Pascals;
}

function setUp(cylinder: Cylinder, operating: Operating, record: CycleRecord): Setup {
  const chamber = chamberOf(cylinder);
  const { samples: n, step } = record;
  const travel = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const angle = (i * step) as CrankDegrees;
    travel[i] = pistonTravel(chamber, angle);
    record.volume[i] = chamber.clearance + chamber.area * travel[i]!;
    record.intakeLift[i] = cylinder.intake.lift * liftShare(cylinder.intake, angle);
    record.exhaustLift[i] = cylinder.exhaust.lift * liftShare(cylinder.exhaust, angle);
  }
  const { lambda, fuel, speed } = operating;
  const fuelPerAir = 1 / (fuel.airPerFuel * lambda);
  const burnt = burntGas(lambda);
  const shut = Math.ceil((cylinder.intake.closes - CYCLE_DEG) / step - 1e-9);
  return {
    cylinder,
    operating,
    chamber,
    record,
    travel,
    speed: meanPistonSpeed(cylinder, speed),
    perDegree: 1 / (6 * speed),
    fresh: freshMixture(fuelPerAir),
    burnt,
    makeup: burntMakeup(lambda, fuelPerAir, burnt.r),
    fuelPerAir,
    mixtureHeat: (fuelPerAir / (1 + fuelPerAir)) * fuel.heat * releasedShare(lambda) * COMBUSTION_EFFICIENCY,
    fire: operating.fire ?? true,
    spark: Math.max(operating.spark, shut * step),
    shut,
    opens: Math.floor(cylinder.exhaust.opens / step + 1e-9),
  };
}

/** The highest sample and its angle, −360 to 360, by a parabola through its neighbours. */
function findPeak(r: CycleRecord): void {
  const { pressure, samples: n, step, sums } = r;
  let best = 0;
  for (let i = 1; i < n; i++) if (pressure[i]! > pressure[best]!) best = i;
  const a = pressure[(best + n - 1) % n]!;
  const b = pressure[best]!;
  const c = pressure[(best + 1) % n]!;
  const bend = a - 2 * b + c;
  const off = bend < 0 ? (a - c) / (2 * bend) : 0;
  sums.peakPressure = (b - ((a - c) * off) / 4) as Pascals;
  sums.peakAngle = ((best >= n / 2 ? best - n : best) * step + off * step) as CrankDegrees;
}

/**
 * Computes the cycle and returns its record: a new one, or `out` written over when its number of samples fits.
 * `from` is a charge to start from, such as the last record's sums.next: near the answer one or two cycles are enough.
 */
export function runCycle(cylinder: Cylinder, operating: Operating, out?: CycleRecord | null, from?: ChargeState | null): CycleRecord {
  return simulate(cylinder, operating, out, from, operating.trapped ? 1 : MOST_CYCLES);
}

/** runCycle that stops after so many cycles, settled or not: for a search that compares cycles of one and the same charge. */
export function simulate(cylinder: Cylinder, operating: Operating, out: CycleRecord | null | undefined, from: ChargeState | null | undefined, most: number): CycleRecord {
  const record = out && out.samples === samplesFor(operating.step ?? (0.5 as CrankDegrees)) ? out : newRecord(cylinder, operating);
  record.cylinder = cylinder;
  record.operating = operating;
  const s = setUp(cylinder, operating, record);
  const { sums } = record;
  const first = operating.trapped ?? from;
  const g: GasState = { p: 0, t: 0, fresh: 0, burnt: 0, exhaustK: s.fire ? FIRST_EXHAUST_K : operating.intakeTemperature };
  let p: number = first?.pressure ?? operating.intakePressure;
  let t: number = first?.temperature ?? operating.intakeTemperature + FIRST_WARMING_K;
  let f = first?.residual ?? FIRST_RESIDUAL;
  const v = record.volume[(((s.shut % record.samples) + record.samples) % record.samples)]!;

  for (let cycle = 1; ; cycle++) {
    const mass = (p * v) / (((1 - f) * s.fresh.r + f * s.burnt.r) * t);
    g.p = p;
    g.t = t;
    g.burnt = f * mass;
    g.fresh = mass - g.burnt;
    sums.charge = mass as Kilograms;
    sums.air = (g.fresh / (1 + s.fuelPerAir)) as Kilograms;
    sums.fuel = (sums.air * s.fuelPerAir) as Kilograms;
    sums.residual = f;
    sums.cycles = cycle;
    shutPart(s, g);
    openPart(s, g);
    const residual = g.burnt / (g.burnt + g.fresh);
    sums.next = { pressure: g.p as Pascals, temperature: g.t as KelvinAbsolute, residual };
    const settled = Math.abs(g.p / p - 1) < 5e-4 && Math.abs(g.t - t) < 0.2 && Math.abs(residual - f) < 2e-4;
    if (settled || cycle >= most) break;
    p = g.p;
    t = g.t;
    f = residual;
  }

  sums.exhaustTemperature = g.exhaustK as KelvinAbsolute;
  sums.netPressure = (sums.netWork / s.chamber.swept) as Pascals;
  sums.pumpingPressure = (sums.grossPressure - sums.netPressure) as Pascals;
  sums.efficiency = s.fire ? sums.netWork / (sums.fuel * operating.fuel.heat) : 0;
  findPeak(record);
  return record;
}

export const meanPistonSpeed = (c: Cylinder, speed: CrankRpm): MetresPerS => ((2 * c.stroke * speed) / 60) as MetresPerS;

/** Force of the gas on the piston at a sample, against the crankcase's pressure under it. */
export const pistonForce = (r: CycleRecord, sample: number, crankcase: Pascals): Newtons =>
  ((r.pressure[sample]! - crankcase) * Math.PI * (r.cylinder.bore / 2) ** 2) as Newtons;

/** Torque of the gas on the crank at a sample: p·dV/dφ by the record's own volumes. */
export function gasTorque(r: CycleRecord, sample: number, crankcase: Pascals): NewtonMetres {
  const n = r.samples;
  const dV = r.volume[(sample + 1) % n]! - r.volume[(sample + n - 1) % n]!;
  return (((r.pressure[sample]! - crankcase) * dV) / (2 * r.step * RAD_PER_DEG)) as NewtonMetres;
}
