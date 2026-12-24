import { describe, expect, it } from 'vitest';
import { resolveDesign } from '../src/designer/constraints.ts';
import { DEFAULT_DESIGN, type DesignPatch } from '../src/designer/design.ts';
import { evaluate, Model } from '../src/designer/physics.ts';
import { designToSpec } from '../src/designer/to-spec.ts';
import { ENGINES, engineById, pageChoices } from '../src/data/engines.ts';
import { buildEngine, type Engine } from '../src/engine/kinematics.ts';
import { systemsOf } from '../src/engine/systems-spec.ts';
import { synthConfig } from '../src/audio/synth.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { CrankRpm, Seconds } from '../src/shared/units.ts';
import { AMBIENT_C } from '../src/systems/air.ts';
import { WARNING_BAR } from '../src/systems/oil.ts';
import { IDLE_LOAD, SystemsSim, type SystemsFrame } from '../src/systems/sim.ts';
import { THERMOSTAT_FULL_C, THERMOSTAT_OPEN_C, WARMUP_SPEED, airFlowShare, frictionBar, frictionKw, thermalParams, thermostatTarget } from '../src/systems/thermal.ts';

const design = (over: DesignPatch): Engine => {
  const d = resolveDesign({ ...DEFAULT_DESIGN, throws: [], ...over });
  return buildEngine(designToSpec(d, evaluate(d)));
};

const DT = 0.05;

const frame = (engine: Engine, over: Partial<SystemsFrame> = {}): SystemsFrame => ({
  theta: 0,
  advance: 0,
  rpm: 800,
  load: IDLE_LOAD,
  throttle: 0,
  boost: 0,
  running: true,
  cranking: false,
  fuelCut: false,
  live: true,
  dt: DT,
  timeScale: 1,
  ...over,
  ...(over.rpm === undefined ? { rpm: Math.max(800, engine.spec.idleRpm) } : {}),
});

const simFor = (engine: Engine, start: 'warm' | 'cold'): SystemsSim => {
  const sim = new SystemsSim();
  sim.configure(engine);
  sim.reset(start);
  return sim;
};

/** Runs model minutes. */
const run = (sim: SystemsSim, f: SystemsFrame, minutes: number, each?: (modelSeconds: number) => void): void => {
  const steps = Math.round((minutes * 60) / (f.dt * WARMUP_SPEED));
  for (let i = 0; i < steps; i++) {
    sim.step(f);
    each?.((i + 1) * f.dt * WARMUP_SPEED);
  }
};

const plain = design({});
const withCooler = design({ oilCooler: 'coolant' });
const airCooled = design({ layout: 'boxer', cylinders: 4, bore: 85.5, stroke: 69, rodLength: 137, cooling: 'fan', compression: 7.5, rpmLimit: 4600 });
const rideCooled = design({ cylinders: 1, bore: 84, stroke: 90, rodLength: 165, valvetrain: 'ohv', cooling: 'ram', compression: 8.5, rpmLimit: 5500 });
const catalogue = ENGINES.flatMap((page) => pageChoices(page.id).map((c) => buildEngine(engineById(c.id)!)));

describe('coolant pump and thermostat', () => {
  it('a centrifugal pump flows in proportion to its speed', () => {
    const sim = simFor(plain, 'warm');
    sim.step(frame(plain, { rpm: 3000 }));
    const at3000 = sim.state.thermal.coolantFlow;
    sim.step(frame(plain, { rpm: 6000 }));
    expect(sim.state.thermal.coolantFlow / at3000).toBeCloseTo(2, 6);
  });

  it('pumps what the EJ205 does (Saab 9-2X: 100 L/min at 3000 rpm, 20 at 760)', () => {
    const ej205 = design({ layout: 'boxer', cylinders: 4, bore: 92, stroke: 75, rodLength: 130.5, charger: 'turbo' });
    const sim = simFor(ej205, 'warm');
    sim.step(frame(ej205, { rpm: 3000 }));
    expect(sim.state.thermal.coolantFlow).toBeCloseTo(100, -1);
    // The real pump falls off a little at idle; the similarity law gives a quarter more there.
    sim.step(frame(ej205, { rpm: 760 }));
    expect(sim.state.thermal.coolantFlow).toBeGreaterThan(15);
    expect(sim.state.thermal.coolantFlow).toBeLessThan(27);
  });

  it('keeps the radiator shut until the wax melts and opens it fully at 95 C', () => {
    for (let tC = 20; tC < 110; tC += 0.5) expect(thermostatTarget(tC + 0.5)).toBeGreaterThanOrEqual(thermostatTarget(tC));
    expect(thermostatTarget(THERMOSTAT_OPEN_C)).toBe(0);
    expect(thermostatTarget(THERMOSTAT_FULL_C)).toBe(1);
    const sim = simFor(plain, 'cold');
    run(sim, frame(plain, { rpm: 2500, load: 0.4 }), 40, () => {
      const s = sim.state.thermal;
      if (s.engineC < THERMOSTAT_OPEN_C - 1) expect(s.radiatorFlow).toBe(0);
    });
    // Held hot, the wax element opens all the way within a few of its time constants.
    const hot = simFor(plain, 'warm');
    hot.state.thermal.engineC = THERMOSTAT_FULL_C + 15;
    hot.step(frame(plain, { rpm: 0, load: 0, running: false, dt: 5 }));
    expect(hot.state.thermal.thermostat).toBeGreaterThan(0.95);
  });
});

describe('the idle a page shows without running the engine', () => {
  it('is loaded as EngineSim loads a running one', () => {
    const sim = new EngineSim(synthConfig(plain).sim);
    sim.start();
    for (let i = 0; i < 48000 * 6; i += 32) sim.step(Seconds(32 / 48000));
    expect(sim.state).toBe('running');
    expect(Math.abs(sim.load - IDLE_LOAD)).toBeLessThan(0.03);
  });
});

describe('warm-up', () => {
  it('a 2-litre engine idling warms from the street to its thermostat in 10 to 18 minutes', () => {
    const sim = simFor(plain, 'cold');
    let reached = -1;
    let oilReached = -1;
    let coolantAt80 = -1;
    run(sim, frame(plain), 40, (t) => {
      if (reached < 0 && sim.state.thermal.engineC >= THERMOSTAT_OPEN_C) reached = t;
      if (coolantAt80 < 0 && sim.state.thermal.engineC >= 80) coolantAt80 = t;
      if (oilReached < 0 && sim.state.thermal.oilC >= 80) oilReached = t;
    });
    expect(reached / 60).toBeGreaterThan(10);
    expect(reached / 60).toBeLessThan(18);
    // The oil lags behind the coolant: it only picks up heat as fast as it circulates.
    expect(oilReached - coolantAt80).toBeGreaterThanOrEqual(60);
    // Idling warm, the thermostat barely opens and holds the coolant just above its opening.
    expect(sim.state.thermal.engineC).toBeGreaterThan(THERMOSTAT_OPEN_C);
    expect(sim.state.thermal.engineC).toBeLessThan(THERMOSTAT_OPEN_C + 4);
    expect(sim.state.thermal.thermostat).toBeLessThan(0.3);
  });

  it('the heat of friction is the designer’s friction times the volume swept a second', () => {
    // A rod of twice the stroke leaves the side load out, as the heat does.
    const d = resolveDesign({ ...DEFAULT_DESIGN, throws: [], stroke: 80, rodLength: 160 });
    expect(d.rodLength / d.stroke).toBeGreaterThan(1.7);
    const model = new Model(d);
    const engine = buildEngine(designToSpec(d, evaluate(d)));
    const p = thermalParams(engine, systemsOf(engine.spec), 300);
    for (const rpm of [2000, 4000, 6000]) {
      expect(frictionBar(p, rpm, 0, 1) - frictionBar(p, 1000, 0, 1)).toBeCloseTo(model.motoringBar(CrankRpm(rpm)) - model.motoringBar(CrankRpm(1000)), 9);
      // A four-stroke sweeps its volume every other turn, and 1e5 Pa over a cubic metre is 100 kJ.
      expect(frictionKw(p, rpm, 0, 1)).toBeCloseTo((frictionBar(p, rpm, 0, 1) * 100 * (p.litres / 1000) * rpm) / 120, 9);
    }
  });

  it('balances heat in and heat out once steady', () => {
    const sim = simFor(plain, 'warm');
    const f = frame(plain, { rpm: 4000, load: 0.6 });
    run(sim, f, 60);
    const s = sim.state.thermal;
    expect(Math.abs(s.toCoolant + s.toOil - s.rejected) / (s.toCoolant + s.toOil)).toBeLessThan(0.01);
  });

  it('at full power the radiator holds the coolant, and the oil runs hotter without a cooler', () => {
    const sim = simFor(plain, 'warm');
    run(sim, frame(plain, { rpm: plain.spec.redlineRpm, load: 1 }), 40);
    expect(sim.state.thermal.engineC).toBeLessThanOrEqual(110);
    expect(sim.state.thermal.oilC).toBeGreaterThan(110);
    expect(sim.state.thermal.oilC).toBeLessThan(140);
    const cooled = simFor(withCooler, 'warm');
    run(cooled, frame(withCooler, { rpm: withCooler.spec.redlineRpm, load: 1 }), 40);
    expect(cooled.state.thermal.oilC).toBeLessThanOrEqual(cooled.state.thermal.engineC + 20);
  });

  it.each([['a fan', airCooled], ['the riding', rideCooled]] as const)('an engine cooled by %s has no coolant, and its oil stays in bounds at full power', (_, engine) => {
    const sim = simFor(engine, 'warm');
    run(sim, frame(engine, { rpm: engine.spec.redlineRpm, load: 1 }), 40);
    // Riding air has nothing to shut; a fan's flaps stand open.
    expect(sim.state.thermal.thermostat).toBeCloseTo(engine === airCooled ? 1 : 0, 6);
    expect(sim.state.thermal.coolantFlow).toBe(0);
    expect(sim.state.thermal.oilC).toBeGreaterThan(90);
    expect(sim.state.thermal.oilC).toBeLessThan(140);
  });

  it('every fan-cooled engine idles with warm oil and the pressure of a warm engine: its flaps hold the air back', () => {
    // Warm oil is 80-100 °C on these engines, and a hot idle a bar or two, not the relief valve's five.
    for (const engine of catalogue) {
      if (systemsOf(engine.spec).cooling !== 'fan') continue;
      for (const start of ['warm', 'cold'] as const) {
        const sim = simFor(engine, start);
        run(sim, frame(engine), 240);
        const { thermal, oil } = sim.state;
        expect(thermal.oilC, `${engine.spec.id} ${start}`).toBeGreaterThan(75);
        expect(thermal.oilC, `${engine.spec.id} ${start}`).toBeLessThan(110);
        expect(oil.reliefOpen, `${engine.spec.id} ${start}`).toBe(false);
        expect(thermal.thermostat, `${engine.spec.id} ${start}`).toBeLessThan(0.5);
      }
    }
  });

  it('the flaps stand shut on a cold fan-cooled engine and open wide when it works hard', () => {
    const sim = simFor(airCooled, 'cold');
    run(sim, frame(airCooled), 1);
    expect(sim.state.thermal.thermostat).toBe(0);
    run(sim, frame(airCooled, { rpm: airCooled.spec.redlineRpm, load: 1 }), 120);
    expect(sim.state.thermal.thermostat).toBeCloseTo(1, 6);
  });

  it('ram air stands still at idle and blows hardest at full speed, as the motorcycle it stands for', () => {
    const { redlineRpm, idleRpm } = rideCooled.spec;
    expect(airFlowShare('ram', idleRpm, redlineRpm, idleRpm, true)).toBeCloseTo(airFlowShare('ram', 0, redlineRpm, idleRpm, false), 9);
    expect(airFlowShare('ram', redlineRpm, redlineRpm, idleRpm, true)).toBe(1);
    expect(airFlowShare('fan', redlineRpm, redlineRpm, idleRpm, true)).toBe(1);
    // Standing at idle it runs hotter than riding along at part throttle.
    const idle = simFor(rideCooled, 'warm');
    run(idle, frame(rideCooled), 60);
    const riding = simFor(rideCooled, 'warm');
    run(riding, frame(rideCooled, { rpm: 0.6 * redlineRpm, load: 0.4 }), 60);
    expect(idle.state.thermal.oilC).toBeGreaterThan(riding.state.thermal.oilC);
    expect(idle.state.thermal.oilC).toBeLessThan(140);
  });

  it('a stopped engine cools steadily, with nothing through the heater', () => {
    const sim = simFor(plain, 'warm');
    let last = sim.state.thermal.engineC;
    run(sim, frame(plain, { running: false, rpm: 0, load: 0 }), 20, () => {
      expect(sim.state.thermal.engineC).toBeLessThanOrEqual(last + 1e-9);
      last = sim.state.thermal.engineC;
      expect(sim.state.thermal.heaterFlow).toBe(0);
    });
    expect(last).toBeLessThan(80);
    expect(last).toBeGreaterThan(AMBIENT_C);
  });

  it('holds still in the demo and in slow motion', () => {
    const sim = simFor(plain, 'cold');
    run(sim, frame(plain, { live: false, load: 0.6, rpm: 3000 }), 30);
    expect(sim.state.thermal.engineC).toBe(AMBIENT_C);
    expect(sim.state.thermal.oilC).toBe(AMBIENT_C);
  });
});

/** Model minutes in coarse steps: the warm-up runs ten model seconds per step, the same equations. */
const settle = (engine: Engine, f: Partial<SystemsFrame>, minutes: number): SystemsSim => {
  const sim = simFor(engine, 'warm');
  const fr = frame(engine, { dt: 0.5, ...f });
  for (let i = 0; i < (minutes * 60) / (fr.dt * WARMUP_SPEED); i++) sim.step(fr);
  return sim;
};

describe('every engine of the catalogue', () => {
  it('stays in bounds held at the limiter on full throttle and full boost, whatever cools it', () => {
    const kinds = new Set<string>();
    for (const e of catalogue) {
      kinds.add(systemsOf(e.spec).cooling);
      const s = settle(e, { rpm: e.spec.redlineRpm, load: 1, throttle: 1, boost: 1 }, 120).state;
      // Motor oil flashes at about 230 C; finned metal of an air-cooled head is sized for 180 C here.
      expect(s.thermal.oilC, `${e.spec.id} oil`).toBeLessThan(150);
      expect(s.thermal.engineC, `${e.spec.id} metal`).toBeLessThan(220);
      expect(s.oil.pressure, `${e.spec.id} oil pressure`).toBeGreaterThan(WARNING_BAR);
      // Garrett asks 40-45 psi of the turbo's feed; the hot oil still gives it 2.8 bar.
      if (e.spec.aspiration.includes('turbo')) expect(s.oil.pressure, `${e.spec.id} turbo feed`).toBeGreaterThanOrEqual(2.8);
    }
    expect([...kinds].sort()).toEqual(['fan', 'liquid', 'ram']);
  });

  it('a warm liquid-cooled engine left idling keeps its thermostat at the opening point', () => {
    for (const e of catalogue) {
      if (systemsOf(e.spec).cooling !== 'liquid') continue;
      // Three minutes on screen, and then long enough to settle.
      expect(settle(e, {}, 60).state.thermal.engineC, `${e.spec.id} after 3 min`).toBeGreaterThanOrEqual(THERMOSTAT_OPEN_C - 3);
      expect(settle(e, {}, 300).state.thermal.engineC, `${e.spec.id} settled`).toBeGreaterThanOrEqual(THERMOSTAT_OPEN_C - 3);
    }
  });
});
