// Crank torque over one engine cycle at full load, relative to its mean: the chart of the article. A piston engine has the
// pressure of the cylinder model, as the drivetrain's torque ripple does (pressure-table.ts), at one operating point: the
// speed of its greatest torque and the charge that gives it. The pistons' inertia is left out, since it depends on the
// speed and the chart shows what the gas does.

import { CrankDegrees, CrankNm, CrankRadPerS, CrankRpm, Kilograms } from '../shared/units.ts';
import { cyclePhase, mod, strokeAt, type Engine } from './kinematics.ts';
import { DIESEL_LAMBDA, pressuresAt, type PressureConditions } from './pressure-table.ts';
import { airOf, cycleTorque, rippleTable } from './torque-ripple.ts';

/** Mean pressure an unboosted engine gives at full load when its torque was never published, bar (MIT 2.61, lecture 15, p. 4). @source combustion/article-torque */
const TYPICAL_BMEP = { petrol: 10, diesel: 10 };
/** How much more a boosted engine usually gives [estimate: 18 bar, within the 15 to 25 of the same page]. @source combustion/article-torque */
const BOOST_GAIN = 1.8;
/** Friction as a mean pressure at middling speed, bar [estimate: the usual range is 1 to 2]. @source combustion/article-torque */
export const FRICTION_BAR = { petrol: 1.4, diesel: 1.8 };
/**
 * Gross mean pressure an atmosphere in the manifold gives, bar: a petrol engine's as measured on Honda's L15B7, a diesel's in
 * the cylinder model and at λ 1, for its fuel, and with it the work, falls as λ grows; less where it burns beside the cylinder.
 * @source combustion/full-load-charge
 */
export const GROSS_PER_CHARGE = { petrol: 12.5, diesel: 12.9, divided: 11.4 };
/** Where an engine gives its greatest torque when nobody published it, of its red line [estimate]. @source combustion/article-torque */
const TORQUE_SPEED = { petrol: 0.6, diesel: 0.45 };

/** The engine at its greatest torque; what is not known is a usual engine's. */
export interface FullLoad extends PressureConditions {
  nm?: CrankNm | null;
  rpm?: CrankRpm | null;
}

/** What the crank gets at full load, N·m, the friction on top of it, and the speed. @source combustion/full-load-charge */
function fullLoad(engine: Engine, load: FullLoad): { mean: number; friction: number; rpm: number } {
  const { fuel, aspiration, redlineRpm } = engine.spec;
  // Torque of one bar of mean pressure over the four strokes: 1e5 Pa on the swept volume, over 4π.
  const nmPerBar = engine.displacementCc / (40 * Math.PI);
  return {
    mean: load.nm ?? TYPICAL_BMEP[fuel] * (aspiration === 'na' ? 1 : BOOST_GAIN) * nmPerBar,
    friction: FRICTION_BAR[fuel] * nmPerBar,
    rpm: load.rpm ?? TORQUE_SPEED[fuel] * redlineRpm,
  };
}

/** The charge an engine needs for its torque, over a full atmospheric one. An unboosted one may need a little more than that: its pipes are tuned. @source combustion/full-load-charge */
export function fullLoadCharge(engine: Engine, load: FullLoad = {}): number {
  const { fuel, systems } = engine.spec;
  const { mean, friction } = fullLoad(engine, load);
  const perCharge = GROSS_PER_CHARGE[systems?.fuelSystem === 'diesel-idi' ? 'divided' : fuel] / (fuel === 'diesel' ? (load.lambda ?? DIESEL_LAMBDA) : 1);
  return (mean + friction) / (engine.displacementCc / (40 * Math.PI)) / perCharge;
}

/** Torque through the cycle over its mean, `samples` points from firing of the first cylinder. */
export function torqueCurve(engine: Engine, load: FullLoad = {}, samples = 360): number[] {
  if (engine.isRotary) return rotaryCurve(engine, samples);
  const { mean, friction, rpm } = fullLoad(engine, load);
  const charge = fullLoadCharge(engine, load);
  const table = rippleTable(engine, Kilograms(0), pressuresAt(engine, [CrankRpm(rpm)], [charge], { ...load, top: charge }))!;
  return cycleTorque(table, CrankNm(mean), CrankNm(friction), charge, airOf(charge, engine.spec.fuel === 'diesel'), CrankRadPerS((rpm * Math.PI) / 30), samples).map((v) => v / mean);
}

/** A rotor's chamber volume over what it sweeps, at its cycle position. */
const chamberVolume = (compression: number, phase: number): number => 1 / (compression - 1) + (1 - Math.cos(phase * 4 * Math.PI)) / 2;

/** Pressure in a rotor's chamber over the atmosphere behind it, bar: polytropic strokes and a Wiebe-style burn. @source combustion/rotary-curve */
function chamberPressure(engine: Engine, phase: number): number {
  const stroke = strokeAt(phase);
  if (stroke === 'intake') return 0;
  if (stroke === 'exhaust') return 0.05;
  const cr = engine.spec.compression;
  const compressed = ((1 + 1 / (cr - 1)) / chamberVolume(cr, phase)) ** 1.32;
  if (stroke === 'compression') return compressed - 1;
  const burn = 1 - Math.exp(-6.9 * (Math.min(phase * engine.cycle, 60) / 60) ** 2.2);
  return compressed * (1 + 2.6 * burn) - 1;
}

/** The rotary's own curve: its faces have no pistons for the ripple table. */
function rotaryCurve(engine: Engine, samples: number): number[] {
  const delta = 0.5 / engine.cycle;
  const cr = engine.spec.compression;
  const out = Array.from({ length: samples }, (_, i) => {
    let torque = 0;
    for (const cyl of engine.cylinders) {
      const phase = cyclePhase(engine, cyl, CrankDegrees((i / samples) * engine.cycle));
      torque += chamberPressure(engine, phase) * (chamberVolume(cr, mod(phase + delta, 1)) - chamberVolume(cr, mod(phase - delta, 1)));
    }
    return torque;
  });
  const mean = out.reduce((a, b) => a + b, 0) / samples;
  return out.map((v) => v / (mean || 1));
}
