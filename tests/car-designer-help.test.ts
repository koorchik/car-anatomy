// What stands behind the «?» of the car builder's controls and what the line under a designer's name says of the
// diagnoses: every control explains itself, the example of what it does is a sentence in the conditional that names
// the option tried, and «чисто» is said of an empty list alone.

import { describe, expect, it } from 'vitest';
import { factoryBuild } from '../src/car-designer/build.ts';
import { buildControls } from '../src/car-designer/controls.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { carMetrics } from '../src/car-designer/metrics.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { sensitivityPass, type ControlEffects } from '../src/car-designer/sensitivity.ts';
import { figuresHtml } from '../src/shell/title-block.ts';
import { CONTROL_WORDS, EFFECT_WORDS, exampleOf } from '../src/ui/car-designer/control-help.ts';
import { changesOf } from '../src/ui/car-designer/figure-text.ts';
import { diagnosesFigure } from '../src/ui/widgets/diagnoses-figure.ts';

const civic = factoryBuild('civic-type-r-fk8');
const ideal = resolveBuild({ ...factoryBuild('subaru-wrx-sti-va'), gearbox: { ideal: { gears: 6, spread: 4.3 } } });

function hintsOf(build: Parameters<typeof sensitivityPass>[0]): ControlEffects[] {
  const pass = sensitivityPass(build);
  for (;;) {
    const r = pass.next();
    if (r.done) return r.value;
  }
}

describe('the «?» of the car builder', () => {
  it('explains every control, and promises an example only where the build has a figure to move', () => {
    const controls = [civic, ideal].flatMap((b) => buildControls(b));
    for (const c of controls) {
      const words = CONTROL_WORDS[c.id];
      expect(words, c.id).toBeDefined();
      expect(words!.help().length, c.id).toBeGreaterThan(20);
      expect(words!.example !== undefined, c.id).toBe(!c.only);
    }
    // And no words are left of a control that is gone.
    expect(Object.keys(CONTROL_WORDS).sort()).toEqual([...new Set(controls.map((c) => c.id))].sort());
  });

  it('has a phrase for every figure of a build', () => {
    expect(Object.keys(EFFECT_WORDS).sort()).toEqual(carMetrics(evaluateBuild(civic)).map((m) => m.id).sort());
  });

  it('gives the example as a sentence of what would be, not as a change that happened', () => {
    for (const build of [civic, ideal]) {
      for (const hint of hintsOf(build)) {
        const text = exampleOf(hint, hint.label);
        expect(text, hint.id).toMatch(/^Наприклад, з .+\.$/);
        expect(text, hint.id).toContain(hint.label);
        expect(text, hint.id).toMatch(/ би?[ .]/);
        expect(text, hint.id).not.toMatch(/→|undefined|NaN|\{|Infinity/);
      }
    }
  }, 60_000);

  it('names the acceleration first when it moved, and three figures at most', () => {
    const tyre = hintsOf(civic).find((h) => h.id === 'tyre')!;
    const text = exampleOf(tyre, tyre.label);
    expect(text).toMatch(/^Наприклад, з шинами «[^»]+» розгін 0–100 км\/год став би [\d,]+ с замість [\d,]+ с, /);
    expect(text.match(/ замість /g)).toHaveLength(3);
    expect(exampleOf({ ...tyre, after: tyre.before }, 'X')).toBe('Наприклад, з шинами «X» показники майже не змінилися б.');
  }, 60_000);

  it('says that the car would no longer reach 100 km/h, and writes no change from or to nothing', () => {
    // A 20 kW single in a Civic: within the minute the model gives a standing start, 100 km/h does not come.
    const engine = hintsOf(civic).find((h) => h.id === 'engine')!;
    expect(engine.after.find((m) => m.id === 'zeroTo100')!.value).toBeNaN();
    expect(exampleOf(engine, engine.label)).toMatch(/» авто не розігналося б до 100 км\/год і за хвилину, максимальна швидкість стала б /);
    // The visitor who picks it reads the same first under the list.
    expect(changesOf(engine.before, engine.after)[0]).toMatchObject({ name: '0–100 км/год', text: expect.stringMatching(/^[\d,]+ с→понад хвилину$/) as string });
    const back = { ...engine, before: engine.after, after: engine.before };
    expect(exampleOf(back, 'X')).toMatch(/» авто розігналося б до 100 км\/год за [\d,]+ с, а зараз не встигає й за хвилину, /);

    const of = (id: string, from: number, to: number): string => {
      const set = (value: number) => engine.before.map((m) => (m.id === id ? { ...m, value } : m));
      return exampleOf({ ...engine, before: set(from), after: set(to) }, 'X');
    };
    expect(of('crankDrop', 0, 7)).toBe('Наприклад, з двигуном «X» двигун сидів би на 7 мм нижче за донорський.');
    expect(of('crankDrop', 64, 0)).toBe('Наприклад, з двигуном «X» двигун сидів би на тій самій висоті, що й у донора.');
    expect(of('fit', 0, 45)).toBe('Наприклад, з двигуном «X» двигун виходив би за відсік на 45 мм.');
    expect(of('fit', 45, 0)).toBe('Наприклад, з двигуном «X» двигун вмістився б у відсік.');
    expect(of('spin', 52, 0)).toBe('Наприклад, з двигуном «X» колеса не буксували б.');
    expect(of('fit', 45, 20)).toContain('на 20 мм замість 45 мм');
  }, 60_000);

  it('gives the oil in litres', () => {
    const oil = buildControls(civic).find((c) => c.id === 'oilL')!;
    expect(oil.kind === 'number' && oil.unit).toBe('л');
  });
});

describe('what the diagnoses found, under a designer’s name', () => {
  const list = (...severities: Array<'fatal' | 'warning' | 'note'>) => severities.map((severity) => ({ severity }));

  it('says «чисто» of an empty list alone, and counts the worst kind there is', () => {
    expect(diagnosesFigure([], '#x')).toEqual({ label: 'Діагнози:', value: 'немає', tone: 'ok', opens: '#x' });
    expect(diagnosesFigure(list('note', 'note'), '#x')).toEqual({ label: 'Примітки:', value: '2', tone: undefined, opens: '#x' });
    expect(diagnosesFigure(list('note', 'warning'), '#x')).toMatchObject({ label: 'Увага:', value: '1', tone: 'warn' });
    expect(diagnosesFigure(list('note', 'fatal', 'warning', 'fatal'), '#x')).toMatchObject({ label: 'Небезпечно:', value: '2', tone: 'bad' });
  });

  it('is a button that says which block it opens', () => {
    expect(figuresHtml([diagnosesFigure(list('note'), '#cd-diagnoses')])).toBe(
      '<button class="title-figure" type="button" data-figure-opens="#cd-diagnoses" title="Показати в «Показниках»"><small>Примітки:</small> 1</button>',
    );
  });
});
