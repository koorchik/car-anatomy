// What a visitor can set on the page «Inside the cylinder» and what the demonstrations say of it (src/ui/cylinder/). Every
// control has to move a figure the page shows or say why it does not, and every sentence of a demonstration that claims a
// more or a less is held here for all the engines the page walks through.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { engineById } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { CrankDegrees, CrankRpm, Hertz, Pascals } from '../src/shared/units.ts';

const context = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, setAttribute: () => {}, getContext: () => context }) });

const { CylinderRun, finish } = await import('../src/ui/cylinder/run.ts');
const { CONTROLS } = await import('../src/ui/cylinder/controls.ts');
const { CYLINDER_DEMOS } = await import('../src/ui/cylinder/demos.ts');
const { figuresOf, resultLine } = await import('../src/ui/cylinder/figures.ts');
const { clampSetup, PETROLS, SPARK_FROM, SPARK_TO } = await import('../src/ui/cylinder/setup.ts');
const { CYLINDER_WALK } = await import('../src/ui/cylinder/choice.ts');
const { flashAt, KNOCK_SHOWN_DEG, ringAt, ringingPressure } = await import('../src/scene/cylinder/knock-ring.ts');
const { KnockFlash } = await import('../src/scene/cylinder/knock-flash.ts');
const { pingSamples } = await import('../src/ui/cylinder/knock-sound.ts');

type Run = InstanceType<typeof CylinderRun>;
const S14 = 'i4/bmw-m3-e30-s14';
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
          finish(run.change(spec.with(run.setup, value), true));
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
    expect(fuel.note(run)).toContain('октан лише відсуває стук');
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
    const wild = clampSetup({ rpm: 99999 as CrankRpm, compression: 40, lambda: -3, fuel: 'diesel' as never, spark: -400 as CrankDegrees }, engine);
    expect(wild).toEqual({ rpm: Math.floor(engine.spec.redlineRpm / 100) * 100, compression: 16, lambda: 0.7, fuel: 'ai95', spark: SPARK_FROM });
    expect(clampSetup(wild, engine)).toEqual(wild);
    expect(clampSetup(factory, engine)).toEqual(factory);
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
    expect(CYLINDER_DEMOS.map((d) => d.id)).toEqual(['cycle', 'spark', 'knock', 'compression', 'mixture']);
    for (const { steps } of CYLINDER_DEMOS) expect(steps.length).toBeGreaterThanOrEqual(2);
    for (const { steps } of CYLINDER_DEMOS) expect(steps.length).toBeLessThanOrEqual(4);
  });

  it('claim only what the model gives, on every engine the page walks through and the hardest it can be linked to', () => {
    // 7:1 with boost and without, the widest bore, and a V8 that no late spark saves at 14:1.
    for (const id of [S14, ...CYLINDER_WALK.map((w) => w.id), 'i5/audi-quattro-wr', 'b2/tatra-11', 'v2/ducati-1299-panigale', 'v8-cross/camaro-ss-lt1']) {
      const run = ready(id);
      /** Each step as the page sets it: the cycle on show, the pale one, the sentence. */
      const played = Object.fromEntries(
        CYLINDER_DEMOS.map((demo) => [
          demo.id,
          demo.steps.map((step) => {
            const against = step.against?.(run);
            finish(run.compare({ ...run.factory, ...step.setup(run) }, against ? { ...run.factory, ...against } : null));
            const text = step.found(run, run.shown!, run.before);
            expect(text, `${id} ${demo.id}`).not.toMatch(/NaN|undefined|null|\{/);
            return { text, now: run.shown!, was: run.before, sums: run.shown!.record.sums, old: run.before?.record.sums, sparks: run.sparks! };
          }),
        ]),
      );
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

      const [even, rich, lean] = played.mixture!;
      const flame = (step: typeof even) => step!.sums.ca90! - step!.now.record.operating.spark;
      for (const step of [rich, lean]) expect(step!.sums.exhaustTemperature, `${id} mixture`).toBeLessThan(even!.sums.exhaustTemperature);
      expect(rich!.sums.efficiency, `${id} rich`).toBeLessThan(even!.sums.efficiency);
      expect(lean!.sums.efficiency, `${id} lean`).toBeGreaterThan(even!.sums.efficiency);
      expect(lean!.sums.netWork, `${id} lean`).toBeLessThan(even!.sums.netWork);
      expect(flame(lean), `${id} lean`).toBeGreaterThan(flame(even));
      expect(lean!.now.record.operating.spark, `${id} lean`).toBeLessThan(even!.now.record.operating.spark);
    }
  }, 240_000);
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
