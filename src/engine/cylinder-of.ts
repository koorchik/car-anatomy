// The cylinder model's input (src/combustion/) from an engine: its bore, crank and valves, its valve events at the moment
// (liveTiming for variable ones), and the air it traps. The cylinder has no waves in its pipes and so cannot fill itself as
// a tuned engine does: the performance model knows that (RpmPoint.fillRatio in src/designer/physics.ts), and here the inlet
// pressure is found that brings the same mass of air in.

import type { ChargeState, Cylinder, Operating, ValveSet } from '../combustion/cylinder.ts';
import { newRecord, runCycle } from '../combustion/cycle.ts';
import { type CrankDegrees, type Degrees, type Kilograms, KilogramsPerM3, type Metres, type Millimetres, mmToM, type Pascals } from '../shared/units.ts';
import type { Engine } from './kinematics.ts';
import type { LiveTiming } from './valve-control.ts';

/** Outside air as RpmPoint.fillRatio counts it, kg/m³: 101.3 kPa and 298 K. @source combustion/outside-air */
export const OUTSIDE_AIR = KilogramsPerM3(101300 / (287 * 298));

/** Slope of a pent roof over four or five valves, and of the shallow chamber two valves leave [estimate]. @source combustion/chamber-guesses */
const PENT_ROOF = 20 as Degrees;
/** @source combustion/chamber-guesses */
const SHALLOW_ROOF = 10 as Degrees;
/** Two valves leave no room for the plug in the middle: how far aside it stands, of the bore [estimate]. @source combustion/chamber-guesses */
const SIDE_PLUG = 0.15;

/** One cylinder of the engine. The valves are its own where the design gives them, else as the 3D model draws them. @source combustion/drawn-valves */
export function cylinderOf(engine: Engine, live?: LiveTiming | null): Cylinder {
  const { spec } = engine;
  if (engine.isRotary) throw new Error(`${spec.id} has rotors, and the cylinder model needs a piston`);
  const count = spec.valvesPerCyl;
  const bore = mmToM(spec.bore);
  const intakes = count === 2 ? 1 : count === 5 ? 3 : 2;
  const sizes = spec.valves;
  const drawn = spec.bore * (count === 2 ? 0.4 : 0.31);
  const lift = sizes ? sizes.lift : spec.bore * 0.115;
  const timing = live?.timing ?? engine.timing;
  const set = (n: number, diameter: number, share: number, opens: number, closes: number): ValveSet => ({
    count: n,
    diameter: mmToM(diameter as Millimetres),
    lift: mmToM((lift * share) as Millimetres),
    opens: opens as CrankDegrees,
    closes: closes as CrankDegrees,
  });
  return {
    bore,
    stroke: mmToM((2 * engine.r) as Millimetres),
    rod: mmToM(engine.l),
    compression: spec.compression,
    roof: count === 2 ? SHALLOW_ROOF : PENT_ROOF,
    plugOffset: (count === 2 ? SIDE_PLUG * bore : 0) as Metres,
    intake: set(intakes, sizes?.intake ?? drawn * 1.06, live?.intakeLift ?? 1, timing.intakeOpen, timing.intakeClose),
    exhaust: set(count - intakes, sizes?.exhaust ?? drawn * 0.92, live?.exhaustLift ?? 1, timing.exhaustOpen, timing.exhaustClose),
  };
}

/** Air one cylinder of the engine traps in a cycle at a fill ratio of the performance model. */
export const airPerCylinder = (engine: Engine, fillRatio: number): Kilograms =>
  ((fillRatio * OUTSIDE_AIR * engine.displacementCc * 1e-6) / engine.spec.cylinders) as Kilograms;

/**
 * The operating point with the inlet pressure that traps this mass of air, within 0.2 %. The one given is where the search
 * starts. A few cycles at a step of 1°. A much later or earlier spark afterwards moves the charge by up to 1 %, through the
 * heat of what is left in the cylinder. A generator that yields after every try, as mbtSearch does, so that a page can
 * stop between them.
 * @source combustion/charge-search
 */
export function* chargeSearch(cylinder: Cylinder, operating: Operating, air: Kilograms): Generator<void, Operating, void> {
  let from: ChargeState | null = null;
  const trial: Operating = { ...operating, step: 1 as CrankDegrees };
  const scratch = newRecord(cylinder, trial);
  const trapped = (p: number): number => {
    const { sums } = runCycle(cylinder, { ...trial, intakePressure: p as Pascals }, scratch, from);
    from = sums.next;
    return sums.air;
  };
  // Air grows almost in a straight line with the inlet pressure, so the secant lands in two or three tries.
  let p0: number = operating.intakePressure;
  let a0 = trapped(p0);
  yield;
  let p1 = (p0 * air) / a0;
  for (let i = 0; i < 6 && Math.abs(a0 / air - 1) > 2e-3; i++) {
    const a1 = trapped(p1);
    yield;
    const slope = (a1 - a0) / (p1 - p0);
    p0 = p1;
    a0 = a1;
    if (slope > 0) p1 = Math.max(1e3, p1 + (air - a1) / slope);
  }
  return { ...operating, intakePressure: p0 as Pascals };
}

/** chargeSearch run to its end. */
export function chargedWith(cylinder: Cylinder, operating: Operating, air: Kilograms): Operating {
  const search = chargeSearch(cylinder, operating, air);
  for (;;) {
    const next = search.next();
    if (next.done) return next.value;
  }
}
