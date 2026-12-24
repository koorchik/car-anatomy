// The diesel on the page «Inside the cylinder»: its injector's rules and jets (src/combustion/injector.ts, jet.ts), what a
// visitor can set, and what the demonstration says, for every diesel layout of the catalogue and variants it can be linked
// to. The drawing of it: tests/cylinder-spray.test.ts.

import { describe, expect, it, vi } from 'vitest';
import { fireRise, firstBurnRate } from '../src/combustion/diesel.ts';
import { injectionOf } from '../src/combustion/injector.ts';
import { dieselLasts } from '../src/systems/diesel-start.ts';
import { breakupTime, jetLength } from '../src/combustion/jet.ts';
import { engineById, ENGINES } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { CrankDegrees, CrankRpm, Kilograms, KilogramsPerM3, Metres, Pascals, Seconds } from '../src/shared/units.ts';

const context = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, setAttribute: () => {}, getContext: () => context }) });

const { DieselRun } = await import('../src/ui/cylinder/diesel-run.ts');
const { DIESEL_CONTROLS } = await import('../src/ui/cylinder/diesel-controls.ts');
const { DIESEL_DEMO } = await import('../src/ui/cylinder/diesel-demos.ts');
const { dieselFigures, dieselLine, mainWait } = await import('../src/ui/cylinder/diesel-figures.ts');
const { clampDiesel } = await import('../src/ui/cylinder/diesel-setup.ts');
const { finish } = await import('../src/ui/cylinder/run.ts');
const { KINDS, kindOf } = await import('../src/ui/cylinder/kinds.ts');

type Run = InstanceType<typeof DieselRun>;
const ready = (id: string): Run => {
  const run = new DieselRun(buildEngine(engineById(id)!));
  finish(run.prepare());
  return run;
};
const set = (run: Run, change: Partial<Run['setup']>) => {
  finish(run.compare({ ...run.factory, ...change }, null));
  return run.shown!.record;
};
/** The ways a diesel gets its fuel: a pump-injector, a chamber beside the cylinder, a truck's pump. */
const DIESELS = ['i4d', 'i5/mercedes-300d-om617', 'i6d'];
const ALL = [...DIESELS, 'i4d/vw-20-tdi-ea288', 'i6d/toyota-1hd-fte'];

describe('the injector and its jets', () => {
  it('spread the fuel over the crank as a pump does: half of it takes half the time, and a pilot is part of it', () => {
    const full = 50e-6 as Kilograms;
    const start = -8 as CrankDegrees;
    const pump = (share: number): number => dieselLasts(0.5, share, 'diesel-pump');
    const whole = injectionOf(full, full, start, false, pump);
    expect(injectionOf(25e-6 as Kilograms, full, start, false, pump).duration).toBeCloseTo(whole.duration / 2, 9);
    for (const fuel of [8e-6, 25e-6, 50e-6] as Kilograms[]) {
      const { duration, pilot } = injectionOf(fuel, full, start, true, pump);
      expect(duration + pilot!.duration).toBeCloseTo((whole.duration * fuel) / full, 9);
      // The pilot is over before the main injection.
      expect(pilot!.start + pilot!.duration).toBeLessThan(start);
      expect(pilot!.share).toBeGreaterThan(0);
      expect(pilot!.share).toBeLessThanOrEqual(0.5);
    }
  });

  it('grow evenly to the break-up and with the square root of time after it, without a step between', () => {
    const [hole, air] = [150e-6 as Metres, 40 as KilogramsPerM3];
    const at = (ms: number, open = 2): number => jetLength((ms / 1e3) as Seconds, (open / 1e3) as Seconds, hole, air);
    const breaks = breakupTime(hole, air) * 1e3;
    expect(breaks).toBeGreaterThan(0.02);
    expect(breaks).toBeLessThan(0.15);
    expect(at(breaks / 2) / at(breaks * 0.999)).toBeCloseTo(0.5, 2);
    expect(at(breaks * 1.001) / at(breaks * 0.999)).toBeCloseTo(1, 1);
    expect(at(1) / at(0.25)).toBeCloseTo(2, 9);
    // Past twice the injection the tip slows further, and it never comes back.
    expect(at(0.401, 0.2) / at(0.399, 0.2)).toBeCloseTo(1, 2);
    expect(at(1.6, 0.2) / at(0.8, 0.2)).toBeLessThan(1.3);
    for (let ms = 0, last = 0; ms < 3; ms += 0.01) {
      const now = at(ms, 0.2);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
  });

  it('reach as far as measured jets do', () => {
    // Zhou et al. (ICLASS 2021), figure 4a, read off: 1200 bar through 0.28 mm for 2 ms; density, ms, mm.
    for (const [air, ms, mm] of [[20, 1, 80], [40, 1, 64], [60, 1, 56], [20, 2, 110], [40, 2, 92], [60, 2, 78], [40, 8, 157], [60, 8, 140]] as const) {
      const length = 1e3 * jetLength((ms / 1e3) as Seconds, 2e-3 as Seconds, 0.28e-3 as Metres, air as KilogramsPerM3, 1200e5 as Pascals);
      expect(Math.abs(length / mm - 1), `${air} kg/m³ after ${ms} ms: ${length.toFixed(0)} mm for ${mm}`).toBeLessThan(0.12);
    }
  });

  it('never draw back, however short the injection', () => {
    const [hole, air] = [150e-6 as Metres, 15 as KilogramsPerM3];
    for (const open of [0.1, 0.4, 0.6, 1, 4]) {
      const breaks = breakupTime(hole, air);
      let last = 0;
      for (let k = 1; k <= 400; k++) {
        const now = jetLength((k * 0.02 * breaks) as Seconds, (open * breaks) as Seconds, hole, air);
        expect(now, `open for ${open} of the break-up`).toBeGreaterThanOrEqual(last);
        // Nor leap: a fiftieth of the break-up time is at most a fiftieth of its length.
        expect(now - last).toBeLessThan(0.0201 * jetLength((0.9999 * breaks) as Seconds, breaks, hole, air));
        last = now;
      }
    }
  });
});

describe('the diesels of the page', () => {
  it('has every diesel layout of the catalogue among those checked here', () => {
    for (const spec of ENGINES.filter((e) => kindOf(e) === 'diesel')) expect(DIESELS, spec.id).toContain(spec.id);
  });

  it('stand at a sound point as the page opens: lit about TDC, burnt out, under a believable pressure', () => {
    for (const id of ALL) {
      const run = ready(id);
      const { sums, diesel } = run.shown!.record;
      // The slow fire of a chamber beside the cylinder is lit sooner, and is half over where the others' are.
      expect(diesel!.mainIgnition, id).toBeGreaterThan(run.prechamber ? -10 : -6);
      expect(sums.ca50, id).toBeGreaterThan(10);
      expect(sums.ca50, id).toBeLessThan(20);
      expect(diesel!.mainIgnition, id).toBeLessThan(4);
      expect(sums.burnt, id).toBeGreaterThan(0.98);
      expect(sums.peakPressure, id).toBeGreaterThan(80e5);
      expect(sums.peakPressure, id).toBeLessThan(190e5);
      expect(sums.peakAngle, id).toBeGreaterThan(2);
      expect(run.isFactory, id).toBe(true);
      // Common nozzles: 0.1 to 0.35 mm.
      expect(run.hole, id).toBeGreaterThan(80e-6);
      expect(run.hole, id).toBeLessThan(400e-6);
      expect(dieselLine(run).every((part) => !part.bad), id).toBe(true);
    }
  });

  it('start their injection where the engine itself does, by its revs and its fuel, and stay there without the pilot', () => {
    const start = DIESEL_CONTROLS.find((c) => c.key === 'start')!;
    const at = (run: Run, change: Partial<Run['setup']>): number => (set(run, change), start.value(run));
    const rail = ready('i4d/vw-20-tdi-ea288');
    expect(at(rail, { rpm: 1000 as CrankRpm })).toBeGreaterThan(0);
    expect(at(rail, { rpm: 4100 as CrankRpm })).toBeLessThan(-10);
    expect(at(rail, { lambda: 3 })).toBeGreaterThan(at(rail, {}));
    expect(at(rail, { pilot: false })).toBe(at(rail, {}));
    const pump = ready('i6d');
    expect(at(pump, { rpm: 1000 as CrankRpm })).toBe(at(pump, {}));
    for (const run of [rail, pump]) {
      expect(start.mark(run)).toBe(start.value(run));
      expect(start.with({ ...run.setup, start: 0 as CrankDegrees }, start.mark(run)!, run).start).toBe('own');
    }
  });

  it('say when the real one burns its fuel beside the cylinder', () => {
    expect(KINDS.diesel.aside(ready('i5/mercedes-300d-om617'))).toContain('передкамері');
    expect(KINDS.diesel.aside(ready('i4d'))).toBeNull();
  });
});

describe('the controls of a diesel', () => {
  it('no control is dead: each moves a figure of the page', () => {
    for (const id of ALL) {
      const run = ready(id);
      for (const spec of DIESEL_CONTROLS) {
        const { from, to, step } = spec.range(run);
        const own = spec.value(run);
        const by = spec.options ? 1 : Math.round((to - from) / 5 / step) * step;
        for (const value of [own - by, own + by].filter((v) => v >= from && v <= to)) {
          finish(run.compare(run.factory, null));
          const before = dieselFigures(run);
          finish(run.change(spec.with(run.setup, value, run), true));
          const after = dieselFigures(run);
          expect((Object.keys(after) as Array<keyof typeof after>).some((k) => Math.abs(after[k] / before[k] - 1) > 1e-3), `${id} ${spec.key} ${value}`).toBe(true);
          expect(run.before, id).not.toBeNull();
        }
      }
    }
  }, 60_000);

  it('keeps a setup from anywhere inside its sliders, and a kept one as it is', () => {
    const { engine, factory } = ready('i6d');
    const wild = clampDiesel({ rpm: 1 as CrankRpm, compression: 99, lambda: 0, start: -400 as CrankDegrees, pilot: 'yes' as never }, engine);
    expect(wild).toMatchObject({ compression: 24, lambda: 1.1, start: -30, pilot: false });
    expect(clampDiesel(wild, engine)).toEqual(wild);
    expect(clampDiesel(factory, engine)).toEqual(factory);
  });

  it('gives every corner of the sliders a cycle, says a fuel that does not light, and that a cold start is not there', () => {
    const run = ready('i4d');
    for (const change of [
      { start: 10, compression: 13, lambda: 1.1, rpm: 4800 },
      { start: 10, compression: 13, lambda: 6, rpm: 1000 },
      { start: -30, compression: 24, lambda: 1.1, rpm: 1000 },
      { start: -30, compression: 24, lambda: 6, rpm: 4800 },
    ] as Array<Partial<Run['setup']>>) {
      for (const pilot of [true, false]) {
        const { sums } = set(run, { ...change, pilot });
        for (const v of [sums.netWork, sums.peakPressure, sums.exhaustTemperature]) expect(Number.isFinite(v)).toBe(true);
        const start = DIESEL_CONTROLS.find((c) => c.key === 'start')!;
        expect(start.note(run)).toMatch(run.shown!.record.diesel!.ignition === null ? /не спалахує/ : /займається/i);
      }
    }
    expect(DIESEL_CONTROLS.find((c) => c.key === 'rpm')!.note(run)).toContain('Холодного пуску модель не рахує');
  });

  it('a pilot shortens the main fuel\'s wait and softens the fire\'s first push', () => {
    for (const id of ALL) {
      const run = ready(id);
      // The lowest revs of the slider, where the note of the control says it is best seen.
      const rpm = DIESEL_CONTROLS.find((c) => c.key === 'rpm')!.range(run).from as CrankRpm;
      const without = set(run, { pilot: false, rpm });
      const start = without.operating.injection!.start;
      const plain = { wait: without.diesel!.mainIgnition! - start, rise: fireRise(without).rate, first: firstBurnRate(without) };
      const waited = mainWait(without)!;
      const record = set(run, { pilot: true, rpm });
      // The line under the charts speaks of the same wait, not of the pilot's own longer one.
      expect(mainWait(record)!, id).toBeLessThan(0.8 * waited);
      expect(dieselLine(run).map((part) => part.text).join(''), id).toContain('Головна порція чекала');
      expect(record.diesel!.mainIgnition! - start, id).toBeLessThan(0.8 * plain.wait);
      expect(fireRise(record).rate, id).toBeLessThan(0.96 * plain.rise);
      expect(firstBurnRate(record), id).toBeLessThan(plain.first);
      expect(firstBurnRate(record), id).toBeLessThan(0.6 * plain.first);
      // The same fuel, and about the same work.
      expect(record.sums.netWork / without.sums.netWork, id).toBeCloseTo(1, 1);
    }
  });
});

describe('the diesel\'s demonstration', () => {
  it('claims only what the model gives, for every diesel', () => {
    for (const id of ALL) {
      const run = ready(id);
      const played = DIESEL_DEMO.steps.map((step) => {
        const against = step.against?.(run);
        finish(run.compare({ ...run.factory, ...step.setup(run) }, against ? { ...run.factory, ...against } : null));
        const text = step.found(run, run.shown!, run.before);
        expect(text, id).not.toMatch(/NaN|undefined|null|\{/);
        const stretch = step.along!(run);
        expect(stretch.to, id).toBeGreaterThan(stretch.from);
        return { text, stretch, record: run.shown!.record, before: run.before?.record };
      });
      const [air, wait, fire, half] = played;
      const at = (r: NonNullable<typeof air>['record'], angle: number): number => (Math.floor(angle / r.step) + r.samples) % r.samples;
      const start = air!.record.operating.injection!.start;
      // Hotter than the 800 K or so that fuel needs to light by itself, with no fuel in it yet.
      expect(air!.record.freshTemperature[at(air!.record, start)]!, id).toBeGreaterThan(850);
      expect(air!.stretch.to, id).toBeLessThan(start);
      const lit = wait!.record.diesel!.ignition!;
      expect(lit, id).toBeGreaterThan(start);
      expect(wait!.stretch.to, id).toBeGreaterThan(lit);
      const share = wait!.record.diesel!.vaporised[at(wait!.record, lit)]! / wait!.record.diesel!.injected[at(wait!.record, lit)]!;
      expect(share, id).toBeGreaterThan(0.2);
      expect(share, id).toBeLessThan(0.95);
      // The pressure leaps from where the fuel lights, though the piston is about to let go.
      expect(fire!.record.sums.peakPressure, id).toBeGreaterThan(1.1 * fire!.record.pressure[at(fire!.record, lit)]!);
      // Half the fuel in the same air: all of it burns, the exhaust is far colder.
      const [a, b] = [half!.record.sums, half!.before!.sums];
      expect(a.fuel / b.fuel, id).toBeCloseTo(0.5, 1);
      expect(a.air / b.air, id).toBeCloseTo(1, 1);
      expect(a.burnt, id).toBeGreaterThan(0.99);
      // The fire is as good; what pushing the same air through costs can still outweigh it, and then the step says so.
      expect(a.grossPressure / a.fuel, id).toBeGreaterThan(b.grossPressure / b.fuel);
      expect(half!.text.includes('прокачати те саме повітря'), id).toBe(a.efficiency < b.efficiency);
      expect(a.exhaustTemperature, id).toBeLessThan(b.exhaustTemperature - 100);
    }
  });
});
