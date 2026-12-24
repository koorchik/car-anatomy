// Crank torque over one engine cycle at full load, relative to its mean: the chart of the article. A piston engine has the
// pressure of the cylinder model, as the drivetrain's torque ripple does (pressure-table.ts), at one operating point: the
// speed of its greatest torque and the charge that gives it. The pistons' inertia is left out, since it depends on the
// speed and the chart shows what the gas does.

import { cyclePhase, mod, strokeAt, type Engine } from './kinematics.ts';
import { pressuresAt, type PressureConditions } from './pressure-table.ts';
import { airOf, cycleTorque, rippleTable } from './torque-ripple.ts';

/** Mean pressure an engine gives at full load when its torque was never published, bar [estimate, an unboosted engine]. */
const TYPICAL_BMEP = { petrol: 10, diesel: 7 };
/** How much more a boosted engine usually gives [estimate]. */
const BOOST_GAIN = 1.8;
/** Friction as a mean pressure at middling speed, bar [estimate: the usual range is 1 to 2]. */
const FRICTION_BAR = { petrol: 1.4, diesel: 1.8 };
/** Gross mean pressure a full atmospheric charge gives in the cylinder model, bar, about; a diesel burns with air to spare. */
const GROSS_PER_CHARGE = { petrol: 11, diesel: 9.5 };
/** Where an engine gives its greatest torque when nobody published it, of its red line [estimate]. */
const TORQUE_SPEED = { petrol: 0.6, diesel: 0.45 };

/** The engine at its greatest torque; what is not known is a usual engine's. */
export interface FullLoad extends PressureConditions {
  nm?: number | null;
  rpm?: number | null;
}

/** Torque through the cycle over its mean, `samples` points from firing of the first cylinder. */
export function torqueCurve(engine: Engine, load: FullLoad = {}, samples = 360): number[] {
  const { fuel, aspiration, redlineRpm } = engine.spec;
  if (engine.isRotary) return rotaryCurve(engine, samples);
  // Torque of one bar of mean pressure over the four strokes: 1e5 Pa on the swept volume, over 4π.
  const nmPerBar = engine.displacementCc / (40 * Math.PI);
  const mean = load.nm ?? TYPICAL_BMEP[fuel] * (aspiration === 'na' ? 1 : BOOST_GAIN) * nmPerBar;
  const friction = FRICTION_BAR[fuel] * nmPerBar;
  const rpm = load.rpm ?? TORQUE_SPEED[fuel] * redlineRpm;
  // The charge an engine needs for its torque. An unboosted one may need a little over a full one: its pipes are tuned.
  const charge = (mean + friction) / nmPerBar / GROSS_PER_CHARGE[fuel];
  const table = rippleTable(engine, 0, pressuresAt(engine, [rpm], [charge], { ...load, top: charge }))!;
  return cycleTorque(table, mean, friction, charge, airOf(charge, fuel === 'diesel'), (rpm * Math.PI) / 30, samples).map((v) => v / mean);
}

/** A rotor's chamber volume over what it sweeps, at its cycle position. */
const chamberVolume = (compression: number, phase: number): number => 1 / (compression - 1) + (1 - Math.cos(phase * 4 * Math.PI)) / 2;

/** Pressure in a rotor's chamber over the atmosphere behind it, bar: polytropic strokes and a Wiebe-style burn. */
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
