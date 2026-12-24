// Crank torque over one engine cycle at full load, relative to its mean: the chart of the article. A piston engine uses
// the same gas cycle as the drivetrain's torque ripple (torque-ripple.ts), so the site has one model of it; the pistons'
// inertia is left out, since it depends on the speed and the chart shows what the gas does.

import { cyclePhase, mod, strokeAt, type Engine } from './kinematics.ts';
import { cycleTorque, exhaustBarFor, rippleTable } from './torque-ripple.ts';

/** Atmospheric pressure, bar, as the torque map takes it. @source combustion/standard-atmosphere */
const ATM_BAR = 1.013;
/** Mean pressure an unboosted engine gives at full load when its torque was never published, bar (MIT 2.61, lecture 15, p. 4). @source combustion/article-torque */
const TYPICAL_BMEP = { petrol: 10, diesel: 10 };
/** How much more a boosted engine usually gives [estimate: 18 bar, within the 15 to 25 of the same page]. @source combustion/article-torque */
const BOOST_GAIN = 1.8;
/** Friction as a mean pressure at middling speed, bar [estimate: the usual range is 1 to 2]. @source combustion/article-torque */
const FRICTION_BAR = { petrol: 1.4, diesel: 1.8 };
/** Gross mean pressure one bar of manifold pressure can give, bar [estimate: a diesel burns with air to spare]. @source combustion/article-torque */
const GROSS_PER_BAR = { petrol: 12.5, diesel: 9.5 };

/** Torque through the cycle over its mean, `samples` points from firing of the first cylinder. `meanNm` is the full-load torque. @source combustion/article-torque */
export function torqueCurve(engine: Engine, meanNm: number | null = null, samples = 360): number[] {
  const table = rippleTable(engine, 0);
  if (!table) return rotaryCurve(engine, samples);
  const { fuel, aspiration } = engine.spec;
  // Torque of one bar of mean pressure over the four strokes: 1e5 Pa on the swept volume, over 4π.
  const nmPerBar = engine.displacementCc / (40 * Math.PI);
  const boosted = aspiration !== 'na';
  const mean = meanNm ?? TYPICAL_BMEP[fuel] * (boosted ? BOOST_GAIN : 1) * nmPerBar;
  const friction = FRICTION_BAR[fuel] * nmPerBar;
  // The charge an engine needs for its torque tells its manifold pressure. Only a turbine holds the exhaust back for it.
  const intakeBar = boosted ? Math.max(ATM_BAR, (mean + friction) / nmPerBar / GROSS_PER_BAR[fuel]) : ATM_BAR;
  return cycleTorque(table, mean, friction, intakeBar, exhaustBarFor(intakeBar, aspiration.includes('turbo')), 0, samples).map((v) => v / mean);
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
      const phase = cyclePhase(engine, cyl, (i / samples) * engine.cycle);
      torque += chamberPressure(engine, phase) * (chamberVolume(cr, mod(phase + delta, 1)) - chamberVolume(cr, mod(phase - delta, 1)));
    }
    return torque;
  });
  const mean = out.reduce((a, b) => a + b, 0) / samples;
  return out.map((v) => v / (mean || 1));
}
