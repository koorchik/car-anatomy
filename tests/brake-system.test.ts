// The brakes that heat (src/brakes/system.ts) and the runs that heat them (src/brakes/runs/): a row of stops, a descent
// and laps. What each run must show is of docs/research/brakes.md; no constant was fitted here.

import { describe, expect, it, vi } from 'vitest';
import { heatCarOf, heatRunOf, type HeatRequest } from '../src/data/brake-heat.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { stopRunOf } from '../src/data/brake-stops.ts';
import { idealFrontShare } from '../src/brakes/balance.ts';
import { descentRun } from '../src/brakes/runs/descent.ts';
import { HEAT_STRIDE, heatCarChannel, heatDuration, newHeatMoment, PHASES, sampleHeat, type HeatRecord } from '../src/brakes/runs/heat-record.ts';
import type { HeatRunOptions } from '../src/brakes/runs/heat-run.ts';
import { LAPS_MAX } from '../src/brakes/runs/laps.ts';
import { PEDAL_MAX } from '../src/brakes/runs/quasi.ts';
import { serveRuns, type RunAnswer } from '../src/brakes/runs/serve.ts';
import type { BrakeSpec, DiscMaterial } from '../src/brakes/spec.ts';
import { BrakeSystem, HEAT_STEP, type PressureUnit } from '../src/brakes/system.ts';
import { DISC_LIMITS, DUCT_FACTOR } from '../src/brakes/thermal.ts';
import { Celsius, Kg, Kmh, M, M3, Ms, Ms2, N, S } from '../src/brakes/units.ts';
import { ColdBrakes } from '../src/brakes/wheel-brakes.ts';
import { RL, WHEELS } from '../src/vehicle/wheel-bus.ts';
import { importsOf } from './import-graph.ts';

const GT4 = 'porsche-718-cayman-gt4';
const E30 = 'bmw-m3-e30';
const LUAZ = 'luaz-969m';
const TESLA = 'tesla-model-3-lr-awd';
const kmh = (v: number): Ms => Ms(v / 3.6);

/** The GT4's brakes of a material, whichever of the two the record has as standard. */
function gt4Option(material: DiscMaterial): string | null {
  const record = brakesOf(GT4)!;
  const is = (spec: BrakeSpec): boolean => spec.front.kind === 'disc' && spec.front.material === material;
  return is(record.spec) ? null : record.options.find((o) => is(o.spec))!.id;
}
const IRON = gt4Option('iron');
const CERAMIC = gt4Option('carbon-ceramic');

const run = (request: HeatRequest): HeatRecord => heatRunOf(request).finish();
const sum = (a: ArrayLike<number>): number => Array.from(a).reduce((x, y) => x + y, 0);

describe('the brake system', () => {
  const spec = brakesOf(E30)!.spec;
  const options = { radius: new Array<number>(WHEELS).fill(0.3), start: Celsius(80) };

  it('holds with cold pads what the cold brakes hold, and less as they fade', () => {
    const system = new BrakeSystem(spec, options);
    const omega = new Float64Array(WHEELS).fill(0.001);
    const pressure = system.press(N(150));
    const out = new Float64Array(WHEELS);
    const cold = new Float64Array(WHEELS);
    const hot = new Float64Array(WHEELS);
    system.torques(pressure, omega, out);
    new ColdBrakes(spec).torques(pressure, omega, cold);
    for (let w = 0; w < WHEELS; w++) expect(out[w]! / cold[w]!).toBeCloseTo(1, 1);
    const faded = new BrakeSystem(spec, { ...options, start: Celsius(750) });
    faded.torques(pressure, omega, hot);
    for (let w = 0; w < WHEELS; w++) expect(hot[w]).toBeLessThan(0.8 * out[w]!);
  });

  it('steps the heat every 10 ms, whatever the step of the car, and keeps every joule', () => {
    const torque = new Float64Array([900, 900, 300, 300]);
    const omega = new Float64Array(WHEELS).fill(60);
    const systems = [1 / 3000, 1 / 1000, 1 / 100].map((dt) => {
      const system = new BrakeSystem(spec, { ...options, insulated: true });
      const before = sum(system.heat.map((h) => h.stored));
      const steps = Math.round(0.5 / dt);
      let changes = 0;
      for (let i = 0; i < steps; i++) {
        const was = system.heat[0]!.bulk;
        system.afterStep(torque, omega, Ms(18), S(dt));
        if (system.heat[0]!.bulk !== was) changes++;
      }
      expect(changes).toBe(Math.round(0.5 / HEAT_STEP));
      expect(sum(system.heatJ)).toBeCloseTo(2400 * 60 * 0.5, 4);
      expect((sum(system.heat.map((h) => h.stored)) - before) / sum(system.heatJ)).toBeCloseTo(1, 6);
      return system;
    });
    for (const s of systems) expect(s.heat[0]!.surface).toBeCloseTo(systems[0]!.heat[0]!.surface, 6);
  });

  it('gets a longer pedal and no harder one from boiled fluid', () => {
    const fresh = new BrakeSystem(spec, { ...options, start: Celsius(170) });
    const old = new BrakeSystem(spec, { ...options, start: Celsius(170) });
    old.water = 0.035;
    expect(old.boiling).toBeLessThan(170);
    fresh.press(N(200));
    old.press(N(200));
    expect(sum(old.vapour)).toBeGreaterThan(0);
    expect(old.foot.pedalTravelM).toBeGreaterThan(1.2 * fresh.foot.pedalTravelM);
    expect(old.friction(0, 50 as never)).toBe(fresh.friction(0, 50 as never));
  });

  /** Valves that let each wheel have a share of the foot's pressure, and drift: electronics with a memory. */
  class DriftingUnit implements PressureUnit<{ v: number }> {
    private readonly share = new Float64Array(WHEELS).fill(1);
    private readonly out = new Float64Array(WHEELS);
    step(foot: ArrayLike<number>, sensors: Readonly<{ v: number }>, dt: S): Float64Array {
      for (let w = 0; w < WHEELS; w++) this.out[w] = foot[w]! * (this.share[w]! -= (0.01 + 0.001 * w) * dt * sensors.v);
      return this.out;
    }
    snapshotSize(): number {
      return WHEELS;
    }
    snapshot(out: Float64Array, offset: number): void {
      out.set(this.share, offset);
    }
    restore(from: Float64Array, offset: number): void {
      this.share.set(from.subarray(offset, offset + WHEELS));
    }
  }

  // (4)
  it('goes on from a snapshot bit for bit, with every field of it at work', () => {
    const made = (): BrakeSystem<{ v: number }> => new BrakeSystem<{ v: number }>(spec, { ...options, start: Celsius(160), unit: new DriftingUnit() });
    const torque = new Float64Array(WHEELS);
    const omega = new Float64Array(WHEELS);
    const dt = S(1 / 3000);
    const drive = (system: BrakeSystem<{ v: number }>, from: number, to: number): void => {
      for (let i = from; i < to; i++) {
        const v = Ms(30 - i * 0.002);
        for (let w = 0; w < WHEELS; w++) omega[w] = v / (0.3 + 0.002 * w);
        system.torques(system.press(N(180 + 20 * Math.sin(i / 50)), { v }, dt), omega, torque);
        system.afterStep(torque, omega, v, dt);
      }
    };
    const size = made().snapshotSize();
    const all = (system: BrakeSystem<{ v: number }>): Float64Array => {
      const out = new Float64Array(size + 3);
      system.snapshot(out, 3);
      return out;
    };
    const one = made();
    one.water = 0.035;
    one.faults.boosterFailed = true;
    one.faults.broken = [false, true];
    one.faults.airM3 = [M3(2e-7), M3(1e-7)];
    drive(one, 0, 4001);
    const taken = all(one);
    // Only a whole circuit stands at nothing: the broken one, its pressure and the torque that it would have made.
    const idle = [...taken.subarray(3)].filter((x) => x === 0).length;
    expect(one.vapour[0]).toBeGreaterThan(0);
    expect(taken[3 + 2]).toBeGreaterThan(0);
    expect(idle).toBeLessThanOrEqual(1 + 4 * (WHEELS / 2));

    const two = made();
    two.restore(taken, 3);
    expect(all(two)).toEqual(taken);
    expect(two.foot).toEqual(one.foot);
    expect(two.vapour).toEqual(one.vapour);
    drive(one, 4001, 8000);
    drive(two, 4001, 8000);
    expect(all(two)).toEqual(all(one));
    expect(two.foot).toEqual(one.foot);
  });

  it('asks for the sensors when it has electronics', () => {
    expect(() => new BrakeSystem<{ v: number }>(spec, { ...options, unit: new DriftingUnit() }).press(N(100))).toThrow(/sensors/);
  });
});

describe('ten stops', () => {
  // (1)
  it.each([GT4, E30, LUAZ, TESLA] as const)('%s: what the car loses, its brakes, tyres, engine and the air take', (car) => {
    const it = heatRunOf({ car, run: { kind: 'stops', stops: 3, gear: car === TESLA ? null : 2 }, heat: { insulated: true } });
    const before = sum(it.system.heat.map((h) => h.stored));
    const { energy, stops } = it.finish().result;
    const from = car === LUAZ ? 80 : 100;
    const lost = (it.car.grip.massKg * kmh(from) ** 2) / 2;
    expect(energy.kinetic / (stops.length * lost)).toBeCloseTo(1, 6);
    // No heat leaves the insulated brakes, so discs and pads must hold what went in.
    const kept = sum(it.system.heat.map((h) => h.stored)) - before;
    expect(Math.abs((kept + energy.tyres + energy.drag + energy.engine) / (energy.kinetic + energy.grade) - 1)).toBeLessThan(0.005);
    expect(energy.tyres).toBeGreaterThan(0);
    if (car !== TESLA) expect(energy.engine).toBeGreaterThan(0);
  });

  // (2)
  it('the first is the same on iron and on ceramic: the tyres stop the car', () => {
    const [iron, ceramic] = ([IRON, CERAMIC] as const).map((option) => run({ car: GT4, option, tyre: 'semi', run: { kind: 'stops', stops: 1 } }).result.stops[0]!);
    expect(iron!.missing).toBe(0);
    expect(ceramic!.missing).toBe(0);
    expect(Math.abs(iron!.metres / ceramic!.metres - 1)).toBeLessThan(0.005);
    expect(iron!.after[0]).not.toBe(ceramic!.after[0]);
  });

  // (3)
  it('fade costs the driver force on the pedal, and way only when the leg has no more', () => {
    const { stops } = run({ car: GT4, option: IRON, tyre: 'semi', run: { kind: 'stops', stops: 15, from: kmh(200) } }).result;
    const enough = stops.filter((s) => s.missing === 0);
    const short = stops.slice(enough.length);
    expect(enough.length).toBeGreaterThan(3);
    expect(short.length).toBeGreaterThan(3);
    for (const s of enough) {
      expect(s.metres / stops[0]!.metres).toBeCloseTo(1, 5);
      expect(s.pedalN).toBeLessThan(PEDAL_MAX);
    }
    expect(enough.at(-1)!.pedalN).toBeGreaterThan(1.5 * stops[0]!.pedalN);
    for (const s of short) {
      expect(s.pedalN).toBe(PEDAL_MAX);
      expect(s.metres).toBeGreaterThan(stops[0]!.metres);
    }
    // The first of them may be short by a hair; the ones after it are longer, and the last plainly.
    for (const s of short.slice(1)) expect(s.metres).toBeGreaterThan(1.01 * stops[0]!.metres);
    expect(short.at(-1)!.metres).toBeGreaterThan(1.025 * stops[0]!.metres);
  });

  it('without an anti-lock the front drums that fade leave the rear ones to lock first, and the way grows', () => {
    const { stops } = run({ car: LUAZ, run: { kind: 'stops' } }).result;
    for (const s of stops) expect(s.missing).toBe(0);
    expect(stops[9]!.metres).toBeGreaterThan(1.05 * stops[0]!.metres);
    for (let i = 4; i < stops.length; i++) expect(stops[i]!.metres).toBeGreaterThan(stops[i - 1]!.metres);
  });

  it('shares the force between the axles of a car with an anti-lock as the ideal split has it', () => {
    const it = heatRunOf({ car: E30, run: { kind: 'stops', stops: 1 } });
    const { grip, radius } = it.car;
    const at = sampleHeat(it.finish(), 1.5, newHeatMoment());
    const [front, rear] = [0, RL].map((w) => at.torqueNm[w]! / radius[w === 0 ? 0 : 1]);
    // The tyre gives a loaded axle a little less than its share, and the air lifts a little off the front.
    const ideal = idealFrontShare({ massKg: Kg(grip.massKg), frontShare: grip.frontShare, cgHeightM: M(grip.cgHeightM), wheelbaseM: M(grip.wheelbaseM) }, at.decel / 9.81);
    expect(Math.abs(front! / (front! + rear!) - ideal)).toBeLessThan(0.02);
  });

  it('a wet road takes longer and leaves the brakes colder', () => {
    const [dry, wet] = (['dry', 'wet'] as const).map((surface) => run({ car: E30, surface, run: { kind: 'stops', stops: 5 } }).result.stops[4]!);
    expect(wet!.metres).toBeGreaterThan(1.3 * dry!.metres);
    expect(wet!.after[0]).toBeLessThan(dry!.after[0]);
  });

  it('brakes no harder than it is asked to', () => {
    const { stops } = run({ car: E30, run: { kind: 'stops', stops: 1, decel: Ms2(4) } }).result;
    expect(stops[0]!.metres).toBeGreaterThan(kmh(100) ** 2 / 8);
    expect(stops[0]!.metres).toBeLessThan(kmh(100) ** 2 / 8 + 0.2 * kmh(100));
  });

  // (7) The best of several, for the machine may be busy with something else.
  it('takes less than 200 ms to work out', () => {
    let best = Infinity;
    for (let i = 0; i < 6; i++) {
      const it = heatRunOf({ car: GT4, run: { kind: 'stops' } });
      const t = performance.now();
      it.finish();
      best = Math.min(best, performance.now() - t);
    }
    expect(best).toBeLessThan(200 * (process.env.CI ? 3 : 1));
  });
});

describe('a descent of 8 %, 20 minutes at 60 km/h', () => {
  const ends = (spec: BrakeSpec, gear: number | null, heat: HeatRunOptions = {}): { bulk: number; result: HeatRecord['result'] } => {
    const it = descentRun(heatCarOf(E30), spec, { gear }, heat);
    const record = it.finish();
    const at = sampleHeat(record, 1200, newHeatMoment());
    return { bulk: at.bulk[0]!, result: record.result };
  };
  const spec = brakesOf(E30)!.spec;
  const vented = ends(spec, null, { stand: S(1800) });

  // (6)
  it('heats the disc more with the clutch open than in a low gear, and a solid one of the same size more still', () => {
    const { front } = spec;
    if (front.kind !== 'disc') throw new Error('the E30 has discs');
    expect(front.vanes).toBeGreaterThan(0);
    const solid = ends({ ...spec, front: { ...front, vanes: 0, cheekM: (front.thicknessM / 2) as typeof front.cheekM } }, null);
    const low = ends(spec, 2);
    expect(vented.bulk).toBeGreaterThan(low.bulk + 100);
    expect(solid.bulk).toBeGreaterThan(vented.bulk + 30);
    expect(low.result.energy.engine).toBeGreaterThan(vented.result.energy.engine);
  });

  it('gives its energy to the brakes, the tyres, the engine and the air', () => {
    const { kinetic, grade, brakes, tyres, drag, engine } = vented.result.energy;
    const way = 1200 * kmh(60);
    expect(grade / (heatCarOf(E30).grip.massKg * 9.81 * way * Math.sin(Math.atan(0.08)))).toBeCloseTo(1, 4);
    expect(Math.abs((brakes + tyres + drag + engine) / (kinetic + grade) - 1)).toBeLessThan(0.005);
    expect(vented.result.lostAt).toBeNull();
  });

  it('has its hottest fluid after it, minutes into the standstill', () => {
    const { standsAt, fluidAt } = vented.result;
    expect(standsAt).toBeGreaterThan(1200);
    expect(fluidAt - standsAt!).toBeGreaterThan(120);
  });
});

it('a low gear on ice holds the car no harder than its tyres do', () => {
  const its = heatRunOf({ car: E30, surface: 'ice', run: { kind: 'stops', stops: 1, gear: 0 } });
  const { grip } = its.car;
  const m = newHeatMoment();
  const record = its.finish();
  // Ice has a tenth of the dry road, and the air of 100 km/h adds half a metre per second squared at most.
  for (let t = 0; t < heatDuration(record); t += 0.5) expect(sampleHeat(record, t, m).decel).toBeLessThan(0.1 * grip.mu * 9.81 * 1.1 + 0.5);
  expect(record.result.stops[0]!.metres).toBeGreaterThan(kmh(100) ** 2 / (2 * (0.1 * grip.mu * 9.81 * 1.1 + 0.5)));
});

it('a hill of ice steeper than its tyres hold loses the car, and the run still ends', () => {
  const { result } = run({ car: E30, surface: 'ice', run: { kind: 'descent', grade: 0.12, speed: kmh(30), lasts: S(200) } });
  expect(result.lostAt).toBeGreaterThan(0);
});

it('the stop at the foot of the hill does not reach back into the last second of the descent', () => {
  const record = run({ car: E30, run: { kind: 'descent', lasts: S(60) } });
  const [steady, end] = [50.5, 59.5].map((t) => sampleHeat(record, t, newHeatMoment()).torqueNm[0]!);
  expect(end! / steady!).toBeCloseTo(1, 2);
});

it('a descent on fluid that boils loses the car, and says when', () => {
  const { result } = run({ car: E30, run: { kind: 'descent' }, heat: { start: Celsius(200), water: 0.035, stand: S(10) } });
  expect(result.lostAt).toBeGreaterThan(0);
  expect(result.lostAt).toBeLessThan(60);
});

describe('the first of the stops', () => {
  // The heat runs and the free car's stop are two models of one brake, one car and one tyre, and a visitor can set both
  // beside each other. On slippery roads the free car's unit is behind the ideal one of the heat run.
  it.each([['bmw-m3-e30', 'classic'], ['bmw-m3-e30', 'street'], ['tesla-model-3-lr-awd', 'street'], ['porsche-718-cayman-gt4', 'semi']] as const)('%s on %s tyres: is as long as the stop of the free car, within 5 %%', (car, tyre) => {
    for (const surface of ['dry', 'wet'] as const) {
      const cold = heatRunOf({ car, tyre, surface, run: { kind: 'stops', stops: 1 } }).finish().result.stops[0]!.metres;
      const free = stopRunOf({ car, tyre, surface, fromKmh: Kmh(100) }).finish().result.brakingM;
      expect(Math.abs(cold / free - 1), surface).toBeLessThan(0.05);
    }
  });
});

describe('laps', () => {
  const window = DISC_LIMITS.window;

  // (5)
  it('at 70 % of the limit an iron disc with ducts works in its window', () => {
    const { laps } = run({ car: GT4, option: IRON, tyre: 'semi', run: { kind: 'laps', laps: 8, pace: 0.7 }, heat: { airflow: DUCT_FACTOR } }).result;
    const last = laps[7]!;
    expect(last.hottest[0]).toBeGreaterThan(window.from);
    expect(last.hottest[0]).toBeLessThan(window.to);
    expect(last.missing).toBe(0);
  });

  it('at the limit and without them the red paint turns', () => {
    const { laps } = run({ car: GT4, option: IRON, tyre: 'semi', run: { kind: 'laps', laps: 8 } }).result;
    expect(laps[7]!.hottest[0]).toBeGreaterThan(DISC_LIMITS.paint.red);
    expect(laps[7]!.pedalN).toBeGreaterThan(laps[0]!.pedalN);
  });

  it('take the time of the lap over the root of the pace, and give their energy away', () => {
    const [full, slow] = [1, 0.64].map((pace) => run({ car: E30, run: { kind: 'laps', laps: 1, pace } }).result);
    expect(slow!.laps[0]!.seconds / full!.laps[0]!.seconds).toBeCloseTo(1 / 0.8, 9);
    for (const { energy: e } of [full!, slow!]) expect(Math.abs((e.brakes + e.tyres + e.drag + e.engine) / e.kinetic - 1)).toBeLessThan(0.005);
  });

  it('of a car with an engine of the designer and no anti-lock: the split costs it what an ideal one has', () => {
    const lap = (pace: number): number => run({ car: LUAZ, run: { kind: 'laps', laps: 1, pace } }).result.laps[0]!.missing;
    expect(lap(1)).toBeGreaterThan(0.05);
    expect(lap(0.8)).toBe(0);
  });

  it('has bounds, and no lap for a car without an engine', () => {
    expect(() => run({ car: E30, run: { kind: 'laps', laps: LAPS_MAX + 1 } })).toThrow(/laps/);
    expect(() => run({ car: E30, run: { kind: 'laps', pace: 0.5 } })).toThrow(/pace/);
    expect(() => run({ car: TESLA, run: { kind: 'laps' } })).toThrow(/no lap/);
  });
});

describe('a run', () => {
  const requests: HeatRequest[] = [
    { car: E30, run: { kind: 'stops', stops: 3 }, heat: { stand: S(60) } },
    { car: LUAZ, run: { kind: 'descent', lasts: S(60), gear: 1 }, heat: { stand: S(60) } },
    { car: GT4, run: { kind: 'laps', laps: 1 }, heat: { stand: S(60) } },
  ];

  it.each(requests)('of $run.kind gives the same bits in portions', (request) => {
    const whole = run(request);
    const parts = heatRunOf(request);
    let portions = 1;
    while (!parts.advance(1)) portions++;
    expect(portions).toBeGreaterThan(2);
    expect(parts.finish()).toEqual(whole);
  });

  it.each(requests)('of $run.kind records it in order, without a hole', (request) => {
    const record = run(request);
    const { data, samples } = record;
    expect(data.length).toBe(samples * HEAT_STRIDE);
    expect(data.every(Number.isFinite)).toBe(true);
    const at = (row: number, c: Parameters<typeof heatCarChannel>[0]): number => data[row * HEAT_STRIDE + heatCarChannel(c)]!;
    for (let row = 1; row < samples; row++) {
      // Only where one phase, stop or lap gives way to the next are there two rows of one time.
      const same = at(row, 'phase') === at(row - 1, 'phase') && at(row, 'count') === at(row - 1, 'count');
      if (same) expect(at(row, 't')).toBeGreaterThan(at(row - 1, 't'));
      else expect(at(row, 't')).toBeGreaterThanOrEqual(at(row - 1, 't'));
      expect(at(row, 'x')).toBeGreaterThanOrEqual(at(row - 1, 'x'));
    }
    const moment = newHeatMoment();
    expect(sampleHeat(record, heatDuration(record), moment).v).toBe(0);
    expect(PHASES[moment.phase]).toBe('stand');
    expect(moment.t).toBeCloseTo(record.result.standsAt! + 60, 2);
    expect(sampleHeat(record, 0, moment).surface[RL]).toBe(20);
    expect(sampleHeat(record, 0.5, moment).powerW[0]).toBeGreaterThanOrEqual(0);
  });

  it('is answered by the worker with its number, and a dropped one is not', async () => {
    const answers: Array<RunAnswer<HeatRecord>> = [];
    const scope = { onmessage: null as ((e: unknown) => void) | null, postMessage: (a: RunAnswer<HeatRecord>) => void answers.push(a) };
    vi.stubGlobal('self', scope);
    try {
      serveRuns(heatRunOf);
      const ask = (data: unknown): void => scope.onmessage!({ data });
      ask({ id: 1, request: requests[0] });
      ask({ id: 2, request: requests[1] });
      ask({ id: 3, request: { car: 'nobody', run: { kind: 'stops' } } });
      ask({ drop: 2 });
      await vi.waitFor(() => expect(answers.length).toBe(2), 5000);
      expect(answers[0]).toEqual({ id: 1, record: run(requests[0]!) });
      expect(answers[1]).toMatchObject({ id: 3, error: expect.stringContaining('nobody') as string });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('knows no page, scene, sound, text or data: only the worker asks the data', () => {
    const seen = new Set<string>();
    const walk = (file: string): void => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const edge of importsOf(file)) walk(edge.to);
    };
    for (const file of ['system', 'runs/ten-stops', 'runs/descent', 'runs/laps', 'runs/heat-record', 'runs/serve']) walk(`src/brakes/${file}.ts`);
    expect([...seen].filter((f) => /^src\/(ui|scene|audio|i18n|data|shell)\//.test(f))).toEqual([]);
  });
});
