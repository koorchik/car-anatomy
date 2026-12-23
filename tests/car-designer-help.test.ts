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
    expect(exampleOf({ ...tyre, effects: [] }, 'X')).toBe('Наприклад, з шинами «X» показники майже не змінилися б.');
  }, 60_000);

  it('gives the oil in litres', () => {
    const oil = buildControls(civic).find((c) => c.id === 'oilL')!;
    expect(oil.kind === 'number' && oil.unit).toBe('л');
  });
});

describe('what the diagnoses found, under a designer’s name', () => {
  const list = (...severities: Array<'fatal' | 'warning' | 'note'>) => severities.map((severity) => ({ severity }));

  it('says «чисто» of an empty list alone, and counts the worst kind there is', () => {
    expect(diagnosesFigure([], '#x')).toEqual({ label: 'Діагнози:', value: 'чисто', tone: 'ok', opens: '#x' });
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
