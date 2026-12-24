// What a visitor can set on the page «Inside the cylinder» and what the demonstrations say of it (src/ui/cylinder/). Every
// control has to move a figure the page shows or say why it does not, and every sentence of a demonstration that claims a
// more or a less is held here for every petrol layout of the catalogue and the engines the page walks through.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CYLINDER_ENGINES } from '../src/data/cylinder-engines.ts';
import { engineById, ENGINES } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { BarGauge, CrankDegrees, CrankRpm, Hertz, Millimetres, Pascals } from '../src/shared/units.ts';

const context = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, setAttribute: () => {}, getContext: () => context }) });

const { CylinderRun, finish } = await import('../src/ui/cylinder/run.ts');
const { CONTROLS } = await import('../src/ui/cylinder/controls.ts');
const { CYLINDER_DEMOS } = await import('../src/ui/cylinder/demos.ts');
const { figuresOf, resultLine } = await import('../src/ui/cylinder/figures.ts');
const { clampSetup, PETROLS, SPARK_FROM, SPARK_TO } = await import('../src/ui/cylinder/setup.ts');
const { kindOf } = await import('../src/ui/cylinder/kinds.ts');
const { flashAt, KNOCK_SHOWN_DEG, ringAt, ringingPressure } = await import('../src/scene/cylinder/knock-ring.ts');
const { KnockFlash } = await import('../src/scene/cylinder/knock-flash.ts');
const { pingSamples } = await import('../src/ui/cylinder/knock-sound.ts');

type Run = InstanceType<typeof CylinderRun>;
const S14 = 'i4/bmw-m3-e30-s14';
const PETROL = [...new Set([...CYLINDER_ENGINES, ...ENGINES.filter((e) => e.layout.kind !== 'wankel').map((e) => e.id)])].filter((id) => kindOf(engineById(id)!) === 'petrol');
const ready = (id: string): Run => {
  const run = new CylinderRun(buildEngine(engineById(id)!));
  finish(run.prepare());
  return run;
};
const set = (run: Run, change: Partial<Run['setup']>) => finish(run.compare({ ...run.factory, ...change }, null));

describe('the controls of the cylinder', () => {
  it('no control is dead: each moves a figure of the page, or says why it does not', () => {
    for (const id of [S14, 'v8-cross', 'i4/civic-type-r-k20c1', 'i1']) {
      const run = ready(id);
      for (const spec of CONTROLS) {
        const { from, to, step } = spec.range(run);
        // From its own value a fair way to each side, or every fuel.
        const own = spec.value(run);
        const by = spec.options ? 1 : Math.round((to - from) / 5 / step) * step;
        const values = spec.options ? spec.options.map((_, i) => i) : [own - by, own + by].filter((v) => v >= from && v <= to);
        for (const value of values.filter((v) => v !== own)) {
          finish(run.compare(run.factory, null));
          const before = figuresOf(run);
          finish(run.change(spec.with(run.setup, value, run), true));
          const after = figuresOf(run);
          const moved = (Object.keys(after) as Array<keyof typeof after>).some((k) => Math.abs(after[k] - before[k]) > 1e-3 * Math.max(1e-3, Math.abs(before[k])));
          expect(moved || spec.note(run) !== null, `${id} ${spec.key} ${value}`).toBe(true);
        }
      }
    }
    // About forty changes, each with its own search for the sparks: some 7 s alone.
  }, 120_000);

  it('says that petrols differ only in knock, where nothing knocks', () => {
    const run = ready('i4');
    set(run, { compression: 7, fuel: 'ai98', rpm: 6000 as CrankRpm });
    const best = figuresOf(run);
    expect(run.sparks!.limit).toBeNull();
    const fuel = CONTROLS.find((c) => c.key === 'fuel')!;
    expect(fuel.note(run)).toContain('вище октанове число лише відсуває стук');
    set(run, { compression: 7, fuel: 'ai95', rpm: 6000 as CrankRpm });
    expect(Math.abs(figuresOf(run).work / best.work - 1)).toBeLessThan(1e-4);
    // The octane numbers of the alcohols and the race petrol are past what the formula was checked for.
    for (const id of PETROLS) {
      set(run, { fuel: id });
      expect((fuel.note(run) ?? '').includes('умовне'), id).toBe(['race', 'e85', 'methanol'].includes(id));
    }
  }, 60_000);

  it('keeps a setup from anywhere inside its sliders, and a kept one as it is', () => {
    const { engine, factory } = ready(S14);
    const wild = clampSetup(
      {
        rpm: 99999 as CrankRpm, compression: 40, lambda: -3, fuel: 'diesel' as never, direct: 'yes' as never, prechamber: 1 as never, spark: -400 as CrankDegrees, throttle: 0, boost: 9 as BarGauge,
        exhaustOpens: 0 as CrankDegrees, exhaustCloses: 720 as CrankDegrees, intakeOpens: 700 as CrankDegrees, intakeCloses: 0 as CrankDegrees, exhaustLift: 0 as Millimetres, intakeLift: 90 as Millimetres,
      },
      engine,
    );
    expect(wild).toEqual({
      rpm: Math.floor(engine.spec.redlineRpm / 100) * 100, compression: 16, lambda: 0.7, fuel: 'ai95', direct: false, prechamber: false, spark: SPARK_FROM, throttle: 0.1, boost: 2,
      exhaustOpens: 70, exhaustCloses: 400, intakeOpens: 400, intakeCloses: 450, exhaustLift: 1, intakeLift: 25,
    });
    expect(clampSetup(wild, engine)).toEqual(wild);
    expect(clampSetup(factory, engine)).toEqual(factory);
  });

  it('gives finite figures with every new control at either end, and with all of them there at once', () => {
    const run = ready(S14);
    const ends = CONTROLS.filter((c) => !['spark', 'fuel', 'rpm', 'lambda', 'compression'].includes(c.key)).map((c) => ({ c, ...c.range(run) }));
    const check = (what: string) => {
      for (const [key, value] of Object.entries(figuresOf(run))) expect(Number.isFinite(value), `${what} ${key}`).toBe(true);
      for (const p of run.shown!.record.pressure) expect(p > 0 && p < 1000e5, `${what} pressure`).toBe(true);
      expect(run.shown!.record.sums.residual, what).toBeLessThanOrEqual(1);
      for (const loop of [true, false]) for (const { text } of [...resultLine(run, false, loop), ...resultLine(run, true, loop)]) expect(text, what).not.toMatch(/NaN|undefined|null|∞|\{/);
    };
    for (const { c, from, to } of ends) {
      for (const value of [from, to]) {
        finish(run.change(c.with(run.factory, value, run), true));
        check(`${c.key} ${value}`);
      }
    }
    for (const side of ['from', 'to'] as const) {
      finish(run.change(ends.reduce((setup, e) => e.c.with(setup, e[side], run), run.factory), true));
      check(side);
    }
  }, 120_000);

  it('meets the air of the power model as the page opens, and lets the cylinder breathe from there', () => {
    const run = ready(S14);
    const { inlet, own } = { inlet: run.inletAt(run.factory)!, own: run.factoryAir! };
    set(run, { throttle: 0.5 });
    expect(run.inletAt(run.setup)! / inlet).toBeCloseTo(0.5, 6);
    expect(run.shown!.record.sums.air / own).toBeLessThan(0.5);
    // The visitor's boost comes with a turbine that holds the exhaust as high.
    set(run, { boost: 0.8 as BarGauge });
    expect(run.shown!.record.sums.air / own).toBeCloseTo((1.013 + 0.8) / 1.013, 1);
    expect(run.shown!.record.operating.exhaustPressure).toBeGreaterThan(1.7e5);
    // A turbo engine without its boost is its own engine with less in front of the valves.
    const turbo = ready('i4/civic-type-r-k20c1');
    const pressed = turbo.boostAt(turbo.factory);
    expect(pressed).toBeGreaterThan(1);
    set(turbo, { boost: 0 as BarGauge });
    expect(turbo.shown!.record.sums.air / turbo.factoryAir!).toBeLessThan(1.15 * (1.013 / (1.013 + pressed)));
  }, 60_000);

  it('warns of a valve that would meet the piston, and never of the factory\'s own timing', () => {
    for (const id of PETROL) {
      const run = new CylinderRun(buildEngine(engineById(id)!));
      expect(run.valveHit(run.factory), id).toBe(0);
    }
    const run = new CylinderRun(buildEngine(engineById(S14)!));
    const early = { ...run.factory, intakeOpens: 290 as CrankDegrees };
    expect(run.valveHit(early)).toBe(0);
    expect(run.valveHit({ ...early, compression: 14, intakeLift: (run.factory.intakeLift * 1.3) as Millimetres })).toBeGreaterThan(1);
    // Each side by its own lift: a low exhaust valve that hangs on clears the piston however high the intake goes later.
    const hangs = { ...run.factory, compression: 16, exhaustCloses: 400 as CrankDegrees, exhaustLift: 5 as Millimetres, intakeOpens: 390 as CrankDegrees };
    expect(run.valveHit({ ...hangs, exhaustLift: 25 as Millimetres })).toBeGreaterThan(1);
    expect(run.valveHit({ ...hangs, intakeLift: 25 as Millimetres })).toBe(0);
  });

  it('is back at the engine\'s own setup when an added boost is taken away', () => {
    const run = ready(S14);
    finish(run.change({ ...run.factory, boost: 0.5 as BarGauge }, true));
    expect(run.isFactory).toBe(false);
    finish(run.change({ ...run.setup, boost: 0 as BarGauge }, true));
    expect(run.isFactory).toBe(true);
    // A turbo engine without its boost is another engine.
    const turbo = ready('i4/civic-type-r-k20c1');
    finish(turbo.change({ ...turbo.factory, boost: 0 as BarGauge }, true));
    expect(turbo.isFactory).toBe(false);
  });

  it('finds the spark again after every change, and says so where none is quiet', () => {
    const run = ready('i4/civic-type-r-k20c1');
    const spark = CONTROLS.find((c) => c.key === 'spark')!;
    finish(run.change({ ...run.setup, compression: 14, fuel: 'ai92' }, true));
    expect(run.sparks!.hopeless).toBe(true);
    expect(run.spark).toBe(SPARK_TO);
    expect(run.shown!.knock).not.toBeNull();
    expect(spark.note(run)).toContain('за будь-якої іскри');
    finish(run.change({ ...run.setup, compression: 8, fuel: 'race' }, true));
    expect(run.sparks!.hopeless).toBe(false);
    expect(run.shown!.knock).toBeNull();
    expect(run.spark).toBe(run.sparks!.best);
  });

  it('marks as loud just the sparks that knock, with the quiet ones far too early left out', () => {
    // A charge lit 60° before TDC can be burnt out before the piston squeezes its rest; boosted, none is quiet so early.
    for (const [id, change] of [[S14, {}], [S14, { compression: 14, fuel: 'ai92' }], ['i4/civic-type-r-k20c1', {}]] as const) {
      const run = ready(id);
      set(run, change);
      const { loud, limit } = run.sparks!;
      const knocks = (spark: number): boolean => {
        set(run, { ...change, spark: spark as CrankDegrees });
        return run.shown!.knock !== null;
      };
      expect(loud, id).toBeLessThan(limit!);
      expect(knocks(limit!), `${id} at the limit`).toBe(false);
      for (const at of [loud! + 1, (loud! + limit!) / 2, limit! - 2]) expect(knocks(at), `${id} ${at}`).toBe(true);
      if (loud! > SPARK_FROM) expect(knocks(loud! - 2), `${id} before the band`).toBe(false);
    }
    const quiet = ready(S14);
    set(quiet, { fuel: 'methanol', compression: 8 });
    expect(quiet.sparks).toMatchObject({ limit: null, loud: null });
  }, 60_000);

  it('says in words that a cycle takes work, not as an efficiency under zero', () => {
    const run = ready(S14);
    set(run, { throttle: 0.28, intakeCloses: 430 as CrankDegrees });
    expect(run.shown!.record.sums.netWork).toBeLessThan(0);
    expect(resultLine(run).map(({ text }) => text)).toContain('ККД немає: цикл забирає роботу, а не дає.');
  }, 60_000);

  it('shows no knock of a spark that is not the setup\'s own while it still looks for it', () => {
    const run = ready(S14);
    const work = run.change({ ...run.setup, compression: 15, fuel: 'ai92' }, true);
    work.next();
    expect(run.searching).toBe(true);
    expect(run.shown!.knock).toBeNull();
    expect(resultLine(run).at(-1)!.text).toBe('Шукаю найкращу іскру…');
    finish(work);
    expect(run.searching).toBe(false);
    expect(resultLine(run).at(-1)!.text).toBe('Стуку немає.');
  });
});

describe('the demonstrations of the cylinder', () => {
  it('have two to four steps each, under the plan\'s addresses', () => {
    expect(CYLINDER_DEMOS.map((d) => d.id)).toEqual(['cycle', 'spark', 'knock', 'compression', 'throttle', 'mixture', 'valves', 'boost', 'injection', 'prechamber']);
    for (const { steps } of CYLINDER_DEMOS) expect(steps.length).toBeGreaterThanOrEqual(2);
    for (const { steps } of CYLINDER_DEMOS) expect(steps.length).toBeLessThanOrEqual(4);
  });

  // 7:1 with boost and without, the widest bore, and a V8 that no late spark saves at 14:1.
  const HARDEST = [...PETROL, 'i5/audi-quattro-wr', 'b2/tatra-11', 'v8-cross/camaro-ss-lt1'];
  /** Each step as the page sets it: the cycle on show, the pale one, the sentence. */
  const play = (id: string, demos: typeof CYLINDER_DEMOS) => {
    const run = ready(id);
    return Object.fromEntries(
      demos.map((demo) => [
        demo.id,
        demo.steps.map((step) => {
          if (step.finds) finish(step.finds(run));
          const against = step.against?.(run);
          finish(run.compare({ ...run.factory, ...step.setup(run) }, against ? { ...run.factory, ...against } : null));
          const text = step.found(run, run.shown!, run.before);
          expect(text, `${id} ${demo.id}`).not.toMatch(/NaN|undefined|null|\{/);
          return { text, now: run.shown!, was: run.before, sums: run.shown!.record.sums, old: run.before?.record.sums, sparks: run.sparks! };
        }),
      ]),
    );
  };
  /** Of the fuel's way and of the pre-chamber: apart from the rest, for the two of them are a long test already. */
  const LAST = ['injection', 'prechamber'];

  it('claim only what the model gives, on every engine the page walks through and the hardest it can be linked to', () => {
    for (const id of HARDEST) {
      const played = play(id, CYLINDER_DEMOS.filter((d) => !LAST.includes(d.id)));
      const flame = (step: (typeof played)[string][number] | undefined) => step!.sums.ca90! - step!.now.record.operating.spark;
      const [early, right, late] = played.spark!;
      expect(early!.sums.netWork, `${id} early`).toBeLessThan(0.99 * right!.sums.netWork);
      expect(early!.sums.peakPressure, `${id} early`).toBeGreaterThan(right!.sums.peakPressure);
      expect(right!.sums.peakAngle, `${id} right`).toBeGreaterThan(3);
      expect(right!.sums.peakAngle, `${id} right`).toBeLessThan(30);
      expect(late!.sums.netWork, `${id} late`).toBeLessThan(right!.sums.netWork);
      expect(late!.sums.peakPressure, `${id} late`).toBeLessThan(right!.sums.peakPressure);
      expect(late!.sums.exhaustTemperature, `${id} late`).toBeGreaterThan(right!.sums.exhaustTemperature);

      const [bang, later, ethanol, less] = played.knock!;
      expect(bang!.now.knock!.share, `${id} knock`).toBeGreaterThan(0.1);
      for (const [name, step] of Object.entries({ later, ethanol, less })) expect(step!.now.knock, `${id} ${name}`).toBeNull();
      expect(later!.sums.netWork, `${id} later`).toBeLessThan(later!.old!.netWork);
      expect(later!.sums.exhaustTemperature, `${id} later`).toBeGreaterThan(later!.old!.exhaustTemperature);
      expect(ethanol!.now.record.operating.spark, `${id} E85`).toBeLessThan(later!.now.record.operating.spark);
      expect(ethanol!.sums.netWork, `${id} E85`).toBeGreaterThan(later!.sums.netWork);
      expect(less!.now.setup.compression, `${id} less`).toBeLessThan(later!.now.setup.compression - 1);
      expect(less!.now.record.operating.spark, `${id} less`).toBeLessThan(later!.now.record.operating.spark);

      const [low, more, most, quiet] = played.compression!;
      for (const [a, b] of [[low, more], [more, most]] as const) {
        expect(b!.sums.efficiency, `${id} squeezed`).toBeGreaterThan(a!.sums.efficiency);
        expect(b!.sums.exhaustTemperature, `${id} squeezed`).toBeLessThan(a!.sums.exhaustTemperature);
      }
      expect(most!.now.knock!.share, `${id} squeezed`).toBeGreaterThan(Math.max(0.2, more!.now.knock?.share ?? 0));
      // A knock at a step that is not about it is said, and so is one that no spark is late enough for.
      for (const step of [low, more]) expect(step!.text.includes('стукає вже тут'), `${id} squeezed`).toBe(step!.now.knock !== null);
      expect(quiet!.text.includes('Стукає навіть з іскрою'), `${id} quiet`).toBe(quiet!.now.knock !== null);
      expect(quiet!.now.knock !== null, `${id} quiet`).toBe(quiet!.sparks.hopeless);
      expect(quiet!.sums.netWork, `${id} quiet`).toBeLessThan(most!.sums.netWork);

      // One small two-valve engine of the hardest chokes at these revs: its sentences say so in place of the claim.
      const chokes = id === 'b2/tatra-11';
      const pumps = (step: (typeof played)[string][number]) => step.sums.pumpingPressure / step.sums.grossPressure;
      const [wide, slit, shut] = played.throttle!;
      expect(wide!.text.includes('клапани цього двигуна'), `${id} open`).toBe(chokes);
      if (!chokes) expect(pumps(wide!), `${id} open`).toBeLessThan(0.05);
      expect(pumps(slit!) - pumps(wide!), `${id} slit`).toBeGreaterThan(0.08);
      expect(slit!.sums.efficiency, `${id} slit`).toBeLessThan(wide!.sums.efficiency);
      expect(Math.abs(shut!.sums.air / slit!.sums.air - 1), `${id} same air`).toBeLessThan(0.025);
      expect(pumps(shut!), `${id} early closing`).toBeLessThan((chokes ? 0.8 : 0.65) * pumps(slit!));
      expect(shut!.sums.efficiency, `${id} early closing`).toBeGreaterThan(1.05 * slit!.sums.efficiency);

      const [soon, just, tardy, both] = played.valves!;
      expect(soon!.text.includes('Клапани цього двигуна малі'), `${id} exhaust early`).toBe(chokes);
      expect(just!.text.includes('Клапани цього двигуна малі'), `${id} exhaust in the middle`).toBe(chokes);
      if (!chokes) expect(soon!.sums.netWork, `${id} exhaust early`).toBeLessThan(0.98 * just!.sums.netWork);
      // Good valves let the gas out fast even so late: a V8 held back by knock loses under a hundredth, but loses.
      expect(tardy!.text, `${id} exhaust late`).not.toContain('Утрачене майже повернула іскра');
      expect(tardy!.sums.netWork, `${id} exhaust late`).toBeLessThan(0.995 * just!.sums.netWork);
      expect(both!.now.setup.exhaustCloses - both!.now.setup.intakeOpens, `${id} overlap`).toBe(50);
      expect(both!.sums.residual, `${id} overlap`).toBeGreaterThan(both!.old!.residual + 0.01);
      expect(flame(both), `${id} overlap`).toBeGreaterThan(both!.old!.ca90! - both!.was!.record.operating.spark);

      const [plain, pressed, waits] = played.boost!;
      expect(plain!.now.setup.boost, `${id} no boost`).toBe(0);
      expect(pressed!.sums.air, `${id} boost`).toBeGreaterThan(1.4 * plain!.sums.air);
      expect(pressed!.sums.netWork, `${id} boost`).toBeGreaterThan(1.4 * plain!.sums.netWork);
      expect(pressed!.sums.peakPressure, `${id} boost`).toBeGreaterThan(plain!.sums.peakPressure);
      // 'The mixture ignites by itself sooner': the limit moves later, or comes to be. One engine of 5.5:1 never knocks.
      if (pressed!.sparks.limit !== null) expect(pressed!.sparks.limit, `${id} boost`).toBeGreaterThan(plain!.sparks.limit ?? -90);
      else expect(waits!.text, `${id} boost`).toContain('не стукає й так');
      expect(waits!.text.includes('Стукає навіть з іскрою'), `${id} waits`).toBe(waits!.now.knock !== null);
      if (pressed!.sparks.limit !== null) {
        expect(waits!.now.record.operating.spark, `${id} waits`).toBeGreaterThan(pressed!.now.record.operating.spark);
        expect(waits!.sums.netWork, `${id} waits`).toBeLessThan(pressed!.sums.netWork);
        expect(waits!.sums.exhaustTemperature, `${id} waits`).toBeGreaterThan(pressed!.sums.exhaustTemperature);
      }

      const [even, rich, lean] = played.mixture!;
      for (const step of [rich, lean]) expect(step!.sums.exhaustTemperature, `${id} mixture`).toBeLessThan(even!.sums.exhaustTemperature);
      expect(rich!.sums.efficiency, `${id} rich`).toBeLessThan(even!.sums.efficiency);
      expect(lean!.sums.efficiency, `${id} lean`).toBeGreaterThan(even!.sums.efficiency);
      expect(lean!.sums.netWork, `${id} lean`).toBeLessThan(even!.sums.netWork);
      expect(flame(lean), `${id} lean`).toBeGreaterThan(flame(even));
      expect(lean!.now.record.operating.spark, `${id} lean`).toBeLessThan(even!.now.record.operating.spark);
    }
  }, 240_000);

  it('claim no more of the injection and the pre-chamber than the model gives, on the same engines', () => {
    for (const id of HARDEST) {
      const played = play(id, CYLINDER_DEMOS.filter((d) => LAST.includes(d.id)));
      const [, sprayed, holds] = played.injection!;
      const chargeAt = (c: NonNullable<Run['shown']>) => c.record.freshTemperature[Math.floor(c.record.cylinder.intake.closes / c.record.step)]!;
      expect(chargeAt(sprayed!.was!) - chargeAt(sprayed!.now), `${id} into the cylinder`).toBeGreaterThan(8);
      expect(sprayed!.sums.air, `${id} into the cylinder`).toBeGreaterThan((id === 'b2/tatra-11' ? 1 : 1.02) * sprayed!.old!.air);
      expect(sprayed!.sums.netWork, `${id} into the cylinder`).toBeGreaterThan(1.005 * sprayed!.old!.netWork);
      for (const c of [holds!.now, holds!.was!]) expect(c.knock, `${id} knocks later`).toBeNull();
      expect(holds!.now.record.operating.spark, `${id} knocks later`).toBeLessThanOrEqual(holds!.was!.record.operating.spark - 1);
      expect(holds!.sums.netWork, `${id} knocks later`).toBeGreaterThan(holds!.old!.netWork);

      const [slow, jets] = played.prechamber!;
      const begins = (c: NonNullable<Run['shown']>) => c.record.sums.ca10! - c.record.operating.spark;
      const burns = (c: NonNullable<Run['shown']>) => c.record.sums.ca90! - c.record.sums.ca10!;
      expect(begins(slow!.now), `${id} lean`).toBeGreaterThan(1.2 * begins(slow!.was!));
      expect(slow!.now.record.operating.spark, `${id} lean`).toBeLessThan(slow!.was!.record.operating.spark);
      for (const of of [begins, burns]) expect(of(jets!.now), `${id} jets`).toBeLessThan(0.75 * of(jets!.was!));
    }
  }, 120_000);
});

describe('a knock as it is shown', () => {
  const knock = { angle: 12 as CrankDegrees, share: 0.3, frequency: 6400 as Hertz, amplitude: 20e5 as Pascals };

  it('starts at the computed moment, stays under the bound and dies away', () => {
    expect(ringAt(null, 20)).toBe(0);
    expect(ringAt(knock, 11.9)).toBe(0);
    expect(flashAt(knock, 11.9)).toBe(0);
    let most = 0;
    for (let a = 12; a < 200; a += 0.5) most = Math.max(most, Math.abs(ringAt(knock, a)));
    expect(most).toBeGreaterThan(0.2 * knock.amplitude);
    expect(most).toBeLessThan(knock.amplitude);
    expect(Math.abs(ringAt(knock, 12 + KNOCK_SHOWN_DEG))).toBeLessThan(0.01 * knock.amplitude);
    // Before TDC as well, where the angle is the end of the cycle.
    expect(flashAt({ ...knock, angle: -5 as CrankDegrees }, 718)).toBeGreaterThan(0.9);
  });

  it('never draws the gas below a vacuum, however large the bound', () => {
    const whole = { ...knock, share: 1, amplitude: 90e5 as Pascals };
    for (let a = 0; a < 200; a++) expect(ringingPressure(10e5, whole, a)).toBeGreaterThan(0);
    expect(ringingPressure(60e5, knock, 24)).toBe(60e5 + ringAt(knock, 24));
    expect(ringingPressure(60e5, null, 24)).toBe(60e5);
  });

  it('flashes at the edge of the bore, away from the plug, and only then', () => {
    const flash = new KnockFlash(4.3);
    const at = flash.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < at.count; i++) {
      const r = Math.hypot(at.getX(i), at.getZ(i));
      expect(r).toBeGreaterThan(0.8 * 4.3);
      expect(r).toBeLessThan(4.3);
    }
    flash.set(knock, 5, -0.5);
    expect(flash.points.visible).toBe(false);
    flash.set(knock, 18, -0.5);
    expect(flash.points.visible).toBe(true);
    flash.set(null, 18, -0.5);
    expect(flash.points.visible).toBe(false);
  });

  it('is heard at the computed frequency', () => {
    const rate = 48000;
    const samples = pingSamples(knock, 3000 as CrankRpm, rate);
    /** Strength of one frequency in the first ping. */
    const level = (f: number): number => {
      let re = 0;
      let im = 0;
      for (let i = 0; i < 1500; i++) {
        re += samples[i]! * Math.cos((2 * Math.PI * f * i) / rate);
        im += samples[i]! * Math.sin((2 * Math.PI * f * i) / rate);
      }
      return Math.hypot(re, im);
    };
    let loudest = 0;
    for (let f = 1000; f < 15000; f += 50) if (level(f) > level(loudest)) loudest = f;
    expect(Math.abs(loudest - knock.frequency)).toBeLessThanOrEqual(50);
    expect(Math.max(...samples)).toBeLessThan(0.6);
  });
});
