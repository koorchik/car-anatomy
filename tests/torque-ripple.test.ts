// Crank torque over the cycle and the dual-mass flywheel (gearboxes plan, stage 18a). The table is checked against what
// the physics says without the model: its parts average to nothing so the map stays the mean, the firing order of an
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
import { buildEngine } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { ATM_BAR, brakeTorque, holdCharge, motoringTorque } from '../src/engine/torque-map.ts';
import { cycleTorque, exhaustBarFor, heatFor, PETROL_BURN, POLYTROPE, pumpingNm, rippleTable, rippleTorque, wiebe, type RippleTable } from '../src/engine/torque-ripple.ts';
import { dmfDemo } from '../src/ui/gearboxes/dmf-demo.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';

const CAR = 'bmw-m3-e30';
const RAD = Math.PI / 30;

const tableOf = (id: string): RippleTable => {
  const spec = engineById(id)!;
  return rippleTable(buildEngine(spec), massesOf(spec).reciprocatingKg)!;
};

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

/** Idle in neutral, part load, full load: speed, rpm; manifold, bar; brake torque and motoring torque, N·m. */
const POINTS = [
  { rpm: 850, intake: 0.35, nm: 2, motoring: 30 },
  { rpm: 3000, intake: 0.7, nm: 90, motoring: 40 },
  { rpm: 6000, intake: 1.0, nm: 220, motoring: 60 },
];

describe('the crank torque table', () => {
  const piston = ENGINES.filter((e) => e.layout.kind !== 'wankel');

  it('is there for every piston engine and not for a rotary', () => {
    for (const spec of ENGINES) {
      const table = rippleTable(buildEngine(spec), massesOf(spec).reciprocatingKg);
      expect(table === null, spec.id).toBe(spec.layout.kind === 'wankel');
    }
  });

  it('has a mean equal to the map torque at every load, for every piston engine', () => {
    for (const spec of piston) {
      const table = rippleTable(buildEngine(spec), massesOf(spec).reciprocatingKg)!;
      for (const p of POINTS) {
        const torque = cycleTorque(table, p.nm, p.motoring, p.intake, exhaustBarFor(p.intake, false), p.rpm * RAD);
        const mean = torque.reduce((s, v) => s + v, 0) / torque.length;
        expect(mean, `${spec.id} at ${p.rpm}`).toBeCloseTo(p.nm, 6);
        // And it does ripple: a mean alone would be a flat line.
        expect(Math.max(...torque) - Math.min(...torque), spec.id).toBeGreaterThan(5);
      }
    }
  });

  it('pumps as the ideal loop does: (p_exhaust − p_intake)·V_d over the cycle, for every piston engine', () => {
    for (const spec of piston) {
      const table = rippleTable(buildEngine(spec), massesOf(spec).reciprocatingKg)!;
      const vd = (Math.PI / 4) * (spec.bore / 1000) ** 2 * (spec.stroke / 1000) * spec.firingOrder.length;
      const intake = 0.4;
      const exhaust = exhaustBarFor(intake, false);
      expect(pumpingNm(table, intake, exhaust) / (((intake - exhaust) * 1e5 * vd) / (4 * Math.PI)), spec.id).toBeCloseTo(1, 3);
    }
  });

  it('turns heat into work a little below the ideal Otto cycle of its compression ratio, 1 − ε^(1−n)', () => {
    // A burn over 50–60° loses a few per cent against an instant one at TDC (Heywood); it can never beat it.
    for (const spec of piston) {
      const table = rippleTable(buildEngine(spec), massesOf(spec).reciprocatingKg)!;
      const work = ((table.burn.at(-1)! / table.cycle) * 4 * Math.PI) / spec.firingOrder.length;
      const otto = 1 - spec.compression ** (1 - POLYTROPE);
      expect(work / otto, spec.id).toBeLessThan(1);
      expect(work / otto, spec.id).toBeGreaterThan(0.85);
    }
  });

  it('burns at idle only what the engine costs to turn at that charge: the pumping is not paid twice', () => {
    // A fired engine making no brake torque: its burn gives the torque that motors it unfired (friction and pumping),
    // and its net indicated torque, the burn less the pumping loop, is friction alone.
    const cd = buildCarDrive(CAR);
    const map = mapWithRipple(cd.map, engineById(carById(CAR)!.engine)!);
    const table = map.ripple!;
    const rpm = map.idleRpm;
    const charge = holdCharge(map, rpm);
    const intake = ATM_BAR * charge;
    const exhaust = exhaustBarFor(intake, false);
    const motoring = motoringTorque(map, rpm, charge);
    const burnNm = (heatFor(table, brakeTorque(map, rpm, charge) + motoring) * table.burn.at(-1)!) / table.cycle;
    expect(burnNm / motoring).toBeCloseTo(1, 6);
    // The map's own friction: the Willans intercept less the pumping out of an empty manifold, which the loop gives.
    const friction = motoring + pumpingNm(table, intake, exhaust);
    expect(friction).toBeGreaterThan(0);
    expect(friction).toBeLessThan(motoring);
  });

  it('averages to nothing over any whole cycle, wherever the step boundaries fall', () => {
    const table = tableOf('i4/bmw-m3-e30-s14');
    const load = { intakeBar: 0.6, exhaustBar: 1.06, heatJ: 600, omega: 300 };
    for (const start of [0, 17.3, 400.9, 1439.5]) {
      const steps = 97;
      let sum = 0;
      for (let i = 0; i < steps; i++) sum += rippleTorque(table, start + (i * 720) / steps, start + ((i + 1) * 720) / steps, load);
      expect(Math.abs(sum / steps)).toBeLessThan(1e-9);
    }
  });

  it('burns half the petrol charge about 10° after TDC, where the best spark timing puts it (Heywood)', () => {
    let ca50 = -20;
    while (wiebe(PETROL_BURN, ca50) < 0.5) ca50 += 0.1;
    expect(ca50).toBeGreaterThan(6);
    expect(ca50).toBeLessThan(14);
  });

  it('has its dominant order at 2 in an inline four, at idle and at full load', () => {
    for (const id of ['i4', 'i4/bmw-m3-e30-s14']) {
      const table = tableOf(id);
      for (const p of [POINTS[0]!, POINTS[2]!]) {
        expect(dominant(cycleTorque(table, p.nm, p.motoring, p.intake, exhaustBarFor(p.intake, false), p.rpm * RAD)), `${id} at ${p.rpm}`).toBe(2);
      }
      // The gas alone fires twice a turn, whatever the load.
      for (const p of POINTS) expect(dominant(cycleTorque(table, p.nm, p.motoring, p.intake, exhaustBarFor(p.intake, false), 0))).toBe(2);
    }
  });

  it('has its dominant order at 4 in an even-firing V8, cross-plane and flat-plane, at every load', () => {
    for (const id of ['v8-cross', 'v8-flat']) {
      const table = tableOf(id);
      for (const p of POINTS) {
        expect(dominant(cycleTorque(table, p.nm, p.motoring, p.intake, exhaustBarFor(p.intake, false), p.rpm * RAD)), `${id} at ${p.rpm}`).toBe(4);
      }
    }
  });

  it('puts the pistons\' inertia of an inline four at 2·m·r²·ω² in the second order, against the gas', () => {
    const spec = engineById('i4/bmw-m3-e30-s14')!;
    const table = tableOf(spec.id);
    const r = spec.stroke / 2000;
    const omega = 600;
    // No pressure anywhere: the inertia alone (the crankcase's atmosphere against an atmosphere in every cylinder cancels).
    const torque = cycleTorque(table, 0, 0, 1.013, 1.013, omega);
    const gasOnly = cycleTorque(table, 0, 0, 1.013, 1.013, 0);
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
        sim.step(0.001);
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
    for (let i = 0; i < 2000; i++) sim.step(0.001);
    for (let i = 0; i < 50; i++) {
      const before = sim.angle;
      sim.step(0.001);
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
