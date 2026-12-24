// Crank torque over the cycle and the dual-mass flywheel (gearboxes plan, stage 18a). The pressures come from the cylinder
// model, and the table is checked against what the physics says without it: its parts average to nothing so the map stays
// the mean, an unfired engine pumps and a fired one stays under the Otto cycle, the firing order of an
// inline four and an even V8 shows in the dominant order, and a car idling in neutral turns its crank and its input
// shaft as LuK measured, with and without a dual-mass flywheel.

import { describe, expect, it } from 'vitest';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { ENGINES, engineById } from '../src/data/engines.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { idleTrace, mapWithRipple } from '../src/drivetrain/dmf-lab.ts';
import { DISC_DAMPER, DMF_DAMPER, DMF_IDLE_DAMPER } from '../src/drivetrain/elements.ts';
import { synthConfig } from '../src/audio/synth.ts';
import { massesOf } from '../src/engine/balance-forces.ts';
import { cylinderOf } from '../src/engine/cylinder-of.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { brakeTorque, holdCharge, motoringTorque } from '../src/engine/torque-map.ts';
import { pressureTable, type PressureTable } from '../src/engine/pressure-table.ts';
import { airOf, cycleTorque, exhaustBarFor, rippleTable, rippleTorque, type RippleTable } from '../src/engine/torque-ripple.ts';
import { BarAbsolute, CrankDegrees, CrankNm, CrankRadPerS, Kilograms, Pascals, RAD_S_PER_RPM, Seconds } from '../src/shared/units.ts';
import { dmfDemo } from '../src/ui/gearboxes/dmf-demo.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';

const CAR = 'bmw-m3-e30';

const CACHE = new Map<string, { pressures: PressureTable; table: RippleTable }>();
/** The cylinder's pressures of an engine and the crank torque made of them, run once. */
const both = (id: string): { pressures: PressureTable; table: RippleTable } => {
  let known = CACHE.get(id);
  if (!known) {
    const spec = engineById(id)!;
    const engine = buildEngine(spec);
    const pressures = pressureTable(engine, { top: spec.aspiration === 'na' ? 1 : 1.8 })!;
    known = { pressures, table: rippleTable(engine, massesOf(spec).reciprocatingKg, pressures)! };
    CACHE.set(id, known);
  }
  return known;
};
const tableOf = (id: string): RippleTable => both(id).table;
const whole = (integral: number[]): number => integral.at(-1)!;

/** Amplitude of each order of crank turns (half orders included) over one 720° cycle sampled evenly. */
function orders(torque: number[], highest = 8): Array<{ order: number; amp: number }> {
  const n = torque.length;
  const out: Array<{ order: number; amp: number }> = [];
  for (let k = 1; k <= 2 * highest; k++) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * k * i) / n;
      re += torque[i]! * Math.cos(a);
      im += torque[i]! * Math.sin(a);
    }
    out.push({ order: k / 2, amp: (2 * Math.hypot(re, im)) / n });
  }
  return out;
}
const dominant = (torque: number[]): number => orders(torque).reduce((a, b) => (b.amp > a.amp ? b : a)).order;

/** Idle in neutral, part load, full load: speed, rpm; the charge over a full one; brake torque and motoring torque, N·m. */
const POINTS = [
  { rpm: 850, charge: 0.35, nm: 2, motoring: 30 },
  { rpm: 3000, charge: 0.7, nm: 90, motoring: 40 },
  { rpm: 6000, charge: 1.0, nm: 220, motoring: 60 },
];
const torqueAt = (table: RippleTable, p: (typeof POINTS)[number], diesel = false, omega = p.rpm * RAD_S_PER_RPM): number[] =>
  cycleTorque(table, CrankNm(p.nm), CrankNm(p.motoring), p.charge, airOf(p.charge, diesel), CrankRadPerS(omega));

describe('the crank torque table', () => {
  // Every layout of the catalogue: its own engine stands for the real ones beside it.
  const piston = ENGINES.filter((e) => e.layout.kind !== 'wankel');

  it('is there for a piston engine and not for a rotary', () => {
    expect(piston.length).toBeGreaterThan(15);
    for (const spec of ENGINES.filter((e) => e.layout.kind === 'wankel')) {
      const engine = buildEngine(spec);
      expect(pressureTable(engine), spec.id).toBeNull();
      expect(rippleTable(engine, Kilograms(1), null), spec.id).toBeNull();
    }
  });

  it('has four speeds from idle to the red line and three charges, as plain data', () => {
    for (const spec of piston) {
      const { pressures, table } = both(spec.id);
      expect(pressures.rpm, spec.id).toHaveLength(4);
      expect(pressures.rpm[0]).toBeCloseTo(Math.max(500, spec.idleRpm), 6);
      expect(pressures.rpm[3]).toBeCloseTo(spec.redlineRpm, 6);
      expect(pressures.charge).toHaveLength(3);
      expect(pressures.fired).toHaveLength(12);
      expect(pressures.unfired).toHaveLength(4 * pressures.air.length);
      for (const row of [...pressures.fired, ...pressures.unfired]) expect(row.every((p) => Number.isFinite(p) && p > 0), spec.id).toBe(true);
      expect(structuredClone(table)).toEqual(table);
    }
  }, 60000);

  it('has a mean equal to the map torque at every load, for every piston engine', () => {
    for (const spec of piston) {
      for (const p of POINTS) {
        const torque = torqueAt(tableOf(spec.id), p, spec.fuel === 'diesel');
        const mean = torque.reduce((s, v) => s + v, 0) / torque.length;
        expect(mean, `${spec.id} at ${p.rpm}`).toBeCloseTo(p.nm, 6);
        // And it does ripple: a mean alone would be a flat line.
        expect(Math.max(...torque) - Math.min(...torque), spec.id).toBeGreaterThan(5);
      }
    }
  }, 60000);

  it('unfired, costs the crank at least the loop of its own valves opening at once, and at a low charge about (p_exhaust − p_intake)·V_d', () => {
    // On top of the loop comes the heat the squeezed air leaves in the walls and the valves' own resistance.
    for (const spec of piston.filter((e) => e.fuel !== 'diesel')) {
      const { pressures, table } = both(spec.id);
      const engine = buildEngine(spec);
      const { intake: inlet, exhaust: outlet } = cylinderOf(engine);
      const [r, l] = [engine.r / 1000, engine.l / 1000];
      const area = (Math.PI / 4) * (spec.bore / 1000) ** 2;
      const volume = (deg: number): number => {
        const a = (deg * Math.PI) / 180;
        return area * (r + l - r * Math.cos(a) - Math.sqrt(l * l - (r * Math.sin(a)) ** 2) + (2 * r) / (spec.compression - 1));
      };
      const intake = 1.013 * pressures.air[0]!;
      const exhaust = exhaustBarFor(BarAbsolute(intake), spec.aspiration.includes('turbo'));
      // The pipe's pressure from the exhaust's opening to the top, the manifold's until the intake shuts, a polytrope between:
      // an exhaust that opens before the bottom gives a part of the pumping back.
      const pressure = (deg: number): number =>
        deg >= outlet.opens && deg < 360 ? exhaust : deg >= 360 && deg < inlet.closes ? intake : intake * (volume(inlet.closes) / volume(deg)) ** 1.35;
      let loop = 0;
      for (let d = 0; d < 720; d += 0.5) loop -= pressure(d + 0.25) * 1e5 * (volume(d + 0.5) - volume(d));
      const cylinders = spec.firingOrder.length;
      const cost = -whole(table.unfired[0]!) / table.cycle;
      expect(cost, spec.id).toBeGreaterThan((loop * cylinders) / (4 * Math.PI));
      expect(cost, spec.id).toBeLessThan((1.25 * (exhaust - intake) * 1e5 * area * 2 * r * cylinders) / (4 * Math.PI));
      // At speed the valves let the gas through less readily, so the pistons work harder on it.
      expect(-whole(table.unfired[3 * pressures.air.length]!) / table.cycle, spec.id).toBeGreaterThan(cost);
    }
  }, 60000);

  it('gets from the fire less than the Otto cycle of its compression ratio would, 1 − ε^(1−1.4)', () => {
    // Real gas is softer than air, the flame takes 50° and the walls take heat: a real engine has half to nine tenths of it.
    for (const spec of piston) {
      const { pressures } = both(spec.id);
      const engine = buildEngine(spec);
      const [r, l] = [engine.r / 1000, engine.l / 1000];
      const area = (Math.PI / 4) * (spec.bore / 1000) ** 2;
      const x = (deg: number) => {
        const a = (deg * Math.PI) / 180;
        return r + l - r * Math.cos(a) - Math.sqrt(l * l - (r * Math.sin(a)) ** 2);
      };
      const work = (i: number, j: number): number => {
        const fired = pressures.fired[i * 3 + j]!;
        const cold = pressures.unfired[i * pressures.air.length + pressures.air.indexOf(airOf(pressures.charge[j]!, spec.fuel === 'diesel'))]!;
        return fired.reduce((sum, p, k) => sum + ((p - cold[k]!) * area * (x(k + 1) - x(k - 1))) / 2, 0);
      };
      // A cylinder filled at the manifold's pressure and 315 K, near enough for so wide a bound.
      const air = (1.013e5 * pressures.charge[1]! * area * 2 * r) / (287 * 315);
      const heat = spec.fuel === 'diesel' ? (air * 42.7e6) / (14.5 * 1.4) : (air * 43e6) / 14.7;
      const otto = 1 - spec.compression ** -0.4;
      const share = work(2, 1) / (heat * otto);
      expect(share, spec.id).toBeLessThan(1);
      expect(share, spec.id).toBeGreaterThan(0.45);
    }
  }, 60000);

  it('peaks 5 to 25° after TDC at part load, where the best spark timing puts it (Heywood: about 16°)', () => {
    for (const spec of piston.filter((e) => e.fuel !== 'diesel')) {
      const { pressures } = both(spec.id);
      const row = pressures.fired[2 * 3]!;
      const at = row.indexOf(Pascals(Math.max(...row)));
      expect(at, spec.id).toBeGreaterThan(5);
      expect(at, spec.id).toBeLessThan(25);
    }
  }, 60000);

  it('burns at idle only what the engine costs to turn at that charge: the pumping is not paid twice', () => {
    // A fired engine making no brake torque burns what motors it unfired, friction and pumping. The unfired table has its
    // own pumping, less than that by the friction the map alone knows.
    const cd = buildCarDrive(CAR);
    const map = mapWithRipple(cd.map, engineById(carById(CAR)!.engine)!);
    const table = map.ripple!;
    const charge = holdCharge(map, map.idleRpm);
    const motoring = motoringTorque(map, map.idleRpm, charge);
    const burnNm = brakeTorque(map, map.idleRpm, charge) + motoring;
    expect(burnNm / motoring).toBeCloseTo(1, 6);
    const [low, next] = [0, 1].map((j) => -whole(table.unfired[j]!) / table.cycle) as [number, number];
    const pumping = low + ((next - low) * (charge - table.air[0]!)) / (table.air[1]! - table.air[0]!);
    expect(pumping).toBeGreaterThan(0);
    expect(pumping).toBeLessThan(motoring);
  });

  it('goes over from one point of the grid to the next without a step, and holds the ends', () => {
    const table = tableOf('i4/bmw-m3-e30-s14');
    const at = (omega: number, charge: number) => rippleTorque(table, CrankDegrees(20), CrankDegrees(21), { charge, air: charge, burnNm: CrankNm(150), omega: CrankRadPerS(omega) });
    for (const omega of [...table.omega]) expect(Math.abs(at(omega * (1 + 1e-7), 0.6) - at(omega * (1 - 1e-7), 0.6))).toBeLessThan(1e-3);
    for (const charge of [...table.charge]) expect(Math.abs(at(300, charge + 1e-7) - at(300, charge - 1e-7))).toBeLessThan(1e-3);
    const inertia = (omega: number) => at(omega, 0.6) - rippleTorque({ ...table, inertia: table.inertia.map(() => 0) }, CrankDegrees(20), CrankDegrees(21), { charge: 0.6, air: 0.6, burnNm: CrankNm(150), omega: CrankRadPerS(omega) });
    const top = table.omega.at(-1)!;
    expect(at(top * 1.2, 0.6) - inertia(top * 1.2)).toBeCloseTo(at(top, 0.6) - inertia(top), 6);
  });

  it('averages to nothing over any whole cycle, wherever the step boundaries fall', () => {
    const table = tableOf('i4/bmw-m3-e30-s14');
    const load = { charge: 0.6, air: 0.6, burnNm: CrankNm(80), omega: CrankRadPerS(300) };
    for (const start of [0, 17.3, 400.9, 1439.5]) {
      const steps = 97;
      let sum = 0;
      for (let i = 0; i < steps; i++) sum += rippleTorque(table, CrankDegrees(start + (i * 720) / steps), CrankDegrees(start + ((i + 1) * 720) / steps), load);
      expect(Math.abs(sum / steps)).toBeLessThan(1e-9);
    }
  });

  it('has its dominant order at 2 in an inline four, at idle and at full load', () => {
    for (const id of ['i4', 'i4/bmw-m3-e30-s14']) {
      const table = tableOf(id);
      for (const p of [POINTS[0]!, POINTS[2]!]) {
        expect(dominant(torqueAt(table, p)), `${id} at ${p.rpm}`).toBe(2);
      }
      // The gas alone fires twice a turn, whatever the load.
      for (const p of POINTS) expect(dominant(torqueAt(table, p, false, 0))).toBe(2);
    }
  });

  it('has its dominant order at 4 in an even-firing V8, cross-plane and flat-plane, at every load', () => {
    for (const id of ['v8-cross', 'v8-flat']) {
      const table = tableOf(id);
      for (const p of POINTS) {
        expect(dominant(torqueAt(table, p)), `${id} at ${p.rpm}`).toBe(4);
      }
    }
  });

  it('puts the pistons\' inertia of an inline four at 2·m·r²·ω² in the second order, against the gas', () => {
    const spec = engineById('i4/bmw-m3-e30-s14')!;
    const table = tableOf(spec.id);
    const r = spec.stroke / 2000;
    const omega = 600;
    // The same gas with and without the pistons' mass: what is left is the inertia alone.
    const torque = cycleTorque(table, CrankNm(0), CrankNm(0), 1, 1, CrankRadPerS(omega));
    const gasOnly = cycleTorque({ ...table, inertia: table.inertia.map(() => 0) }, CrankNm(0), CrankNm(0), 1, 1, CrankRadPerS(omega));
    const inertia = torque.map((v, i) => v - gasOnly[i]!);
    const second = orders(inertia).find((o) => o.order === 2)!.amp;
    expect(second / (2 * massesOf(spec).reciprocatingKg * r * r * omega * omega)).toBeCloseTo(1, 1);
  });
});

describe('the crank under a car idling in neutral, the clutch up', () => {
  const cd = buildCarDrive(CAR);
  const spec = engineById(carById(CAR)!.engine)!;
  const records = { car: cd.car, drive: cd.drive, gearbox: cd.gearbox, map: cd.map };
  const disc = idleTrace(records, spec, DISC_DAMPER);
  const dmf = idleTrace(records, spec, DMF_IDLE_DAMPER);

  it('keeps the idle speed, with the ripple averaging out', () => {
    for (const r of [disc, dmf]) expect(Math.abs(r.meanRpm / cd.map.idleRpm - 1)).toBeLessThan(0.02);
  });

  it('turns the crank of a petrol four 0.3–2° either side of a steady turn (LuK: even a diesel rarely past ±2°)', () => {
    expect(disc.crankDeg).toBeGreaterThan(0.3);
    expect(disc.crankDeg).toBeLessThan(2);
    expect(dmf.crankDeg).toBeLessThan(2);
  });

  it('with a dual-mass flywheel cuts the input shaft\'s irregularity by at least 90 % (LuK: 93–95 %)', () => {
    expect(1 - dmf.inputSwingRpm / disc.inputSwingRpm).toBeGreaterThan(0.9);
    expect(1 - dmf.inputDeg / disc.inputDeg).toBeGreaterThan(0.9);
    // LuK's magnification factor, the gearbox side's irregularity over the engine's, is far below 1 with the flywheel,
    // while the disc's mode above the firing frequency passes it on and more.
    expect(dmf.inputSwingRpm / dmf.crankSwingRpm).toBeLessThan(0.1);
    expect(disc.inputSwingRpm / disc.crankSwingRpm).toBeGreaterThan(1);
  });

  it('puts the dual-mass flywheel\'s mode below the firing frequency at idle and the disc\'s above it (LuK)', () => {
    expect(dmf.modeHz).toBeGreaterThan(7.5);
    expect(dmf.modeHz).toBeLessThan(15);
    expect(dmf.modeHz).toBeLessThan(dmf.firingHz);
    expect(disc.modeHz).toBeGreaterThan(disc.firingHz);
  });

  it('with the damping chosen for shifts, the flywheel lets much more through at idle: why it has its own', () => {
    const shift = idleTrace(records, spec, DMF_DAMPER);
    expect(shift.inputSwingRpm).toBeGreaterThan(2 * dmf.inputSwingRpm);
  });

  it('changes nothing for a load that does not want the ripple, even with the table on the map', () => {
    const run = (ripple: boolean) => {
      const map = ripple ? mapWithRipple(cd.map, spec) : cd.map;
      const load = new VehicleLoad(vehicleLoadSpec(cd));
      const sim = new EngineSim(synthConfig(buildEngine(spec)).sim);
      sim.attach(new LoadedCrank(map, load));
      sim.startImmediately();
      const trace: number[] = [];
      for (let i = 0; i < 1500; i++) {
        sim.step(Seconds(0.001));
        trace.push(sim.rpm, sim.angle);
      }
      return trace;
    };
    expect(run(true)).toEqual(run(false));
  });

  it('moves the angle with the rippling speed alone, without the made-up ripple of the free path', () => {
    const map = mapWithRipple(cd.map, spec);
    const load = new VehicleLoad({ ...vehicleLoadSpec(cd), ripple: true });
    const sim = new EngineSim(synthConfig(buildEngine(spec)).sim);
    sim.attach(new LoadedCrank(map, load));
    sim.startImmediately();
    for (let i = 0; i < 2000; i++) sim.step(Seconds(0.001));
    for (let i = 0; i < 50; i++) {
      const before = sim.angle;
      sim.step(Seconds(0.001));
      expect(sim.physicalRipple).toBe(true);
      expect(((sim.angle - before + 720) % 720) / (sim.rpm * 6 * 0.001)).toBeCloseTo(1, 9);
    }
  });

  it('gives the demonstration its charts and numbers from the same runs', () => {
    const demo = dmfDemo(cd);
    expect(demo.steps).toHaveLength(2);
    for (const step of demo.steps) {
      const chart = step.chart!();
      expect(chart.lines).toHaveLength(2);
      for (const line of chart.lines) expect(line.values).toHaveLength(chart.t.length);
      // Every line stays on the scale: the chart clamps nothing that matters.
      for (const line of chart.lines) for (const v of line.values) expect(Math.abs(v - chart.centre)).toBeLessThanOrEqual(chart.half);
      expect(step.result()).toMatch(/\d/);
    }
    // Two engine cycles of a four at idle.
    expect(demo.steps[0]!.chart!().t.at(-1)! * cd.map.idleRpm * 6).toBeCloseTo(2 * 720, -1);
  });
});
