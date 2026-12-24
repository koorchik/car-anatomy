// «How a car works» (#/how, stage H1 of docs/superpowers/plans/2026-12-23-how-a-car-works.md): the ten steps as data.
// Their order and addresses, how much a card may say, and that the numbers in its words follow from the car's records.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findMbt } from '../src/combustion/mbt.ts';
import { FULL_THROTTLE } from '../src/combustion/reference.ts';
import { carById } from '../src/data/cars.ts';
import { engineById } from '../src/data/engines.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { evaluate } from '../src/designer/physics.ts';
import { airPerCylinder, chargedWith, cylinderOf } from '../src/engine/cylinder-of.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { PA_PER_BAR } from '../src/shared/units.ts';
import { itemNavModel } from '../src/shell/nav.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { whereFrom } from '../src/ui/how/about.ts';
import { howFigures, STROKE } from '../src/ui/how/figures.ts';
import { howCardHtml, howTitle, swipeMove } from '../src/ui/how/page.ts';
import { HOW_CAR, HOW_STEP_IDS, HOW_STEPS, howHref, howRoute, howStepAt } from '../src/ui/how/steps.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { CAR_SYSTEMS } from '../src/vehicle/car-systems.ts';

const car = SECTIONS.find((s) => s.id === 'car')!;
/** A6, 105 × 148 mm: the postcard of the tyre's step. */
const POSTCARD_CM2 = 10.5 * 14.8;
const textOf = (id: (typeof HOW_STEP_IDS)[number]): string => HOW_STEPS.find((s) => s.id === id)!.text();

/** The cards of the plan, «Тексти»: '**1. Title.** text', '*Спробуй:* …', '*Буває інакше:* label (`#/…`) · …'. */
const planned = readFileSync(new URL('../docs/superpowers/plans/2026-12-23-how-a-car-works.md', import.meta.url), 'utf8')
  .split('### Тексти')[1]!
  .split(/^### /m)[0]!
  .trim()
  .split(/\n\n/)
  .map((block) => {
    const [first, attempt, ways] = block.split('\n');
    const [, title, text] = /^\*\*\d+\. (.+?)\.\*\* (.+)$/.exec(first!)!;
    return { title, text, try: attempt!.replace('*Спробуй:* ', ''), ways: ways!.startsWith('*Буває інакше:* ') ? [...ways!.matchAll(/(?:^\*[^*]+\* |· )(.+?) \(`(#[^`]+)`/g)].map((m) => ({ label: m[1], href: m[2] })) : [] };
  });

describe('the steps', () => {
  // The owner took the ten texts as they stand in the plan (2026-12-23): a card says them word for word.
  it.each(HOW_STEPS.map((s, at) => [s.id, at] as const))('%s has the plan\'s own words', (_id, at) => {
    const step = HOW_STEPS[at]!;
    expect(planned).toHaveLength(HOW_STEPS.length);
    expect({ title: step.title(), text: step.text(), try: step.try(), ways: step.others.map((o) => ({ label: o.label(), href: o.href })) }).toEqual(planned[at]);
  });

  it('are ten, in the order the force takes, then the whole car', () => {
    expect(HOW_STEPS.map((s) => s.id)).toEqual(['fuel', 'piston', 'crank', 'clutch', 'gears', 'differential', 'tyre', 'spring', 'brakes', 'whole']);
    expect([...HOW_STEP_IDS]).toEqual(HOW_STEPS.map((s) => s.id));
    expect(OVERVIEW_CARS).toContain(HOW_CAR);
  });

  it.each(HOW_STEPS.map((s, at) => [s.id, at] as const))('%s has an address that comes back the same', (id, at) => {
    const href = howHref(id);
    expect(href).toBe(`#/how/${id}`);
    const route = parseRoute(href);
    expect(route).toMatchObject({ section: 'car', page: 'how', path: [id] });
    expect(formatRoute(route)).toBe(href);
    expect(formatRoute(howRoute(id))).toBe(href);
    expect(howStepAt(route.path)).toBe(at);
  });

  it('open at the first without a word or on a word nobody knows', () => {
    expect(parseRoute('#/how')).toMatchObject({ section: 'car', page: 'how' });
    for (const hash of ['#/how', '#/how/', '#/how/gearbox', '#/how/Fuel']) expect(howStepAt(parseRoute(hash).path), hash).toBe(0);
  });

  it.each(HOW_STEPS.map((s) => [s.id, s] as const))('%s says one thought in at most three sentences', (_id, step) => {
    const sentences = step.text().split(/(?<=[.!?])\s+/).filter(Boolean);
    expect(sentences.length).toBeLessThanOrEqual(3);
    expect(step.title().length).toBeGreaterThan(3);
    // The line stands after «Try:», so it goes on in a small letter, and is one sentence.
    expect(step.try()).toMatch(/^\p{Ll}/u);
    expect(step.try().match(/[.!?]/g)).toHaveLength(1);
  });

  it('look from above the floor, at a system of the car, and stand still on the wheel', () => {
    for (const step of HOW_STEPS) {
      expect(Math.hypot(...step.from), step.id).toBeGreaterThan(0.5);
      expect(step.from[1], step.id).toBeGreaterThanOrEqual(0);
      if (step.system) expect(CAR_SYSTEMS, step.id).toContain(step.system);
    }
    expect(HOW_STEPS.filter((s) => s.motion === 'rest').map((s) => s.id)).toEqual(['tyre', 'spring', 'brakes']);
    expect(HOW_STEPS.filter((s) => !s.system).map((s) => s.id)).toEqual(['whole']);
  });
});

describe('the numbers in the words', () => {
  const f = howFigures();

  it('one drop of fuel, burnt in two thousandths of a second', () => {
    expect(textOf('fuel')).toContain('одну краплю');
    // 20 drops of water from the standard dropper weigh 1000 mg (Ph. Eur. 2.1.1), 0.05 mL each; real ones are from about half to twice that.
    expect(f.fuel * 1000).toBeGreaterThan(0.025);
    expect(f.fuel * 1000).toBeLessThan(0.1);
    expect(textOf('fuel')).toContain('дві тисячні секунди');
    expect(Math.round(f.burn)).toBe(2);
  });

  it('three such cars on the piston', () => {
    expect(textOf('piston')).toContain('три таких авто');
    expect(Math.floor(f.carsOnPiston)).toBe(3);
  });

  it('the burning and the push are those of the site’s own cylinder at the speed the panel names', () => {
    const spec = engineById(carById(HOW_CAR)!.engine)!;
    const engine = buildEngine(spec);
    const cylinder = cylinderOf(engine);
    const fill = evaluate(designFromSpec(spec)).points.reduce((a, b) => (Math.abs(b.rpm - STROKE.at) < Math.abs(a.rpm - STROKE.at) ? b : a)).fillRatio;
    const operating = chargedWith(cylinder, { ...FULL_THROTTLE, speed: STROKE.at, lambda: 0.9 }, airPerCylinder(engine, fill));
    const { spark, record } = findMbt(cylinder, operating);
    const peak = record.sums.peakPressure / PA_PER_BAR - 1.013;
    expect(Math.abs((record.sums.ca90! - spark) / STROKE.burn - 1)).toBeLessThan(0.04);
    expect(Math.abs(peak / STROKE.peak - 1)).toBeLessThan(0.04);
  });

  it('12 turns in the first gear and a little over three in the fifth, from the teeth', () => {
    expect(textOf('gears')).toContain('12 обертів');
    expect(Math.round(f.turns.first)).toBe(12);
    expect(f.turns.first).toBeCloseTo(3.717 * 3.25, 1);
    expect(textOf('gears')).toContain('трохи більше ніж три оберти');
    expect(f.turns.fifth).toBeCloseTo(3.25, 2);
  });

  it('almost 9 metres further for the outer wheel, whatever the radius', () => {
    expect(textOf('differential')).toContain('майже 9 метрів');
    expect(f.outerFurther).toBeGreaterThan(8.9);
    expect(f.outerFurther).toBeLessThan(9);
  });

  it('a patch the size of a postcard', () => {
    expect(textOf('tyre')).toContain('листівку');
    expect(Math.abs(f.patchCm2 / POSTCARD_CM2 - 1)).toBeLessThan(0.15);
  });

  it('a litre and a half of water, and three times as far on snow', () => {
    expect(textOf('brakes')).toContain('півтора літра води');
    expect(f.boiled).toBeGreaterThan(1.4);
    expect(f.boiled).toBeLessThan(1.6);
    expect(textOf('brakes')).toContain('втричі довша');
    expect(Math.round(f.snowLonger)).toBe(3);
  });

  it('are all explained in «About the route»', () => {
    const lines = whereFrom(f);
    expect(lines.length).toBeGreaterThanOrEqual(7);
    for (const { words, from } of lines) {
      expect(words.length).toBeGreaterThan(3);
      expect(from).toMatch(/\d/);
      expect(from).not.toMatch(/NaN|undefined|\{/);
    }
  });
});

describe('the card and the way between the steps', () => {
  it('counts the step, and its buttons end with the route', () => {
    expect(howCardHtml(2)).toContain('Крок 3 з 10');
    expect(howCardHtml(2)).toContain(HOW_STEPS[2]!.title());
    expect(howCardHtml(2)).not.toContain('disabled');
    expect(howCardHtml(0)).toMatch(/data-demo-move="prev" disabled/);
    // The last step has no «Next» with nowhere to go: the ways on from the route stand in its place (how-way-back.test.ts).
    expect(howCardHtml(HOW_STEPS.length - 1)).not.toContain('data-demo-move="next"');
    expect(howCardHtml(HOW_STEPS.length - 1)).toMatch(/data-demo-move="prev">/);
    // A page is not closed like a demonstration.
    expect(howCardHtml(2)).not.toContain('data-demo-move="close"');
  });

  it('gives ItemNav and ← → the steps on both sides, in the route’s own words', async () => {
    const catalogue = await car.catalogue();
    const nav = (at: number) => itemNavModel(car, catalogue, howRoute(HOW_STEPS[at]!.id), undefined, howTitle(at).walk).nav!;
    expect(nav(0).prev).toBeUndefined();
    expect(nav(0).next).toMatchObject({ href: '#/how/piston', text: 'Наступний', label: 'Наступний крок: Поршень' });
    expect(nav(4).prev!.href).toBe('#/how/clutch');
    expect(nav(4).next!.href).toBe('#/how/differential');
    expect(nav(9).next).toBeUndefined();
    expect(nav(4).kind).toBe('tool');
    // «All cars» is not the way on here: a quiet button, and a phone leaves the walk to the card.
    expect(nav(4)).toMatchObject({ all: { quiet: true }, onCard: true });
  });

  it('turns with a swipe across the card, not with a scroll or a tap', () => {
    expect(swipeMove(-80, 10)).toBe('next');
    expect(swipeMove(80, -10)).toBe('prev');
    expect(swipeMove(-20, 0)).toBeNull();
    expect(swipeMove(-80, 70)).toBeNull();
  });
});
