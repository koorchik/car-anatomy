// The overview's words about a car (stage C1d): the article's «Як ще буває» leads from each overview car to every other
// one with another layout, the «Не звірено» line names every unverified field in words instead of printing the
// record's path, a system card marks a figure the record could not verify as an estimate, and the oil card says where
// the pump draws from in the car's own sump.

import { describe, expect, it, vi } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { pageIndex } from '../src/vehicle/links.ts';
import { carArticleHtml } from '../src/ui/car/article.ts';
import { systemsOf } from '../src/engine/systems-spec.ts';
import { summaryLine } from '../src/ui/car/markup.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');
const { systemCards } = await import('../src/ui/car/cards.ts');

const NO_PAGES = pageIndex({});

describe('the article beside the overview', () => {
  it('has at least two layouts to compare: the brief puts a row of «Як ще буває» in every car’s article', () => {
    expect(new Set(OVERVIEW_CARS.map((id) => summaryLine(carById(id)!))).size).toBeGreaterThanOrEqual(2);
  });

  it.each(OVERVIEW_CARS)('%s: «Як ще буває» leads to every other overview car with another layout, and not to itself', (id) => {
    const car = carById(id)!;
    const html = carArticleHtml(car, NO_PAGES);
    const others = html.split('Як ще буває')[1] ?? '';
    expect(others, id).not.toBe('');
    for (const other of OVERVIEW_CARS.filter((o) => o !== id).map((o) => carById(o)!)) {
      const linked = others.includes(`href="#/car/${other.id}"`);
      expect(linked, `${id} → ${other.id}`).toBe(summaryLine(other) !== summaryLine(car));
    }
    expect(others.includes(`href="#/car/${id}"`)).toBe(false);
  });

  it.each(OVERVIEW_CARS)('%s: names every unverified field in words', (id) => {
    const car = carById(id)!;
    const verify = carArticleHtml(car, NO_PAGES).match(/<p class="verify">([^<]*)<\/p>/)?.[1] ?? '';
    expect(verify).not.toBe('');
    for (const path of car.unverified) expect(verify, path).not.toContain(path);
  });

  it.each(OVERVIEW_CARS)('%s: tells the sources apart when several come from one site', (id) => {
    const car = carById(id)!;
    const line = carArticleHtml(car, NO_PAGES).split('Джерела: ')[1] ?? '';
    const names = [...line.matchAll(/rel="noopener">([^<]*)<\/a>/g)].map((m) => m[1]);
    expect(names.length, id).toBe(car.sources.length);
    expect(new Set(names).size, id).toBe(names.length);
  });
});

describe('the body card', () => {
  it.each(OVERVIEW_CARS)('%s: marks the ground clearance as an estimate exactly when the record could not verify it', (id) => {
    const car = carById(id)!;
    const cards = systemCards(car, new CarAssembly(carInputs(id)));
    const row = cards.body.rows.find(([k]) => k === 'Дорожній просвіт')!;
    expect(row, id).toBeDefined();
    expect(row[1].includes('(оцінка)'), id).toBe(car.unverified.includes('dimensions.groundClearanceM'));
  });
});

describe('the M3 E30 behind its propshaft (stage C8a)', () => {
  const car = carById('bmw-m3-e30')!;
  const assembly = new CarAssembly(carInputs(car.id));
  const cards = systemCards(car, assembly);

  it('names its halfshafts card for the propshaft too, with the shaft as drawn', () => {
    expect(cards.halfshafts.name).toBe('Кардан і піввісі');
    const length = cards.halfshafts.rows.find(([k]) => k.startsWith('Кардан'))!;
    expect(length[1]).toContain('(оцінка)');
    const angle = cards.halfshafts.rows.find(([k]) => k.startsWith('Кут'))!;
    expect(angle[1]).toContain(`${(assembly.axleModel!.layout.angles[0] * 180 / Math.PI).toFixed(1).replace('.', ',')}°`);
  });

  it('gives its final drive the catalogue’s teeth and locking value, and its gearbox no final drive of its own', () => {
    const rows = Object.fromEntries(cards['final-drive'].rows);
    expect(rows['Головна передача']).toBe('3,25');
    expect(rows['Зубці головної передачі']).toBe('39 : 12');
    expect(rows['Блокування під тягою']).toBe('25 %');
    expect(cards.gearbox.text).toContain('карданом');
  });

  it('says its split, centre of mass and inertias are a 325i’s, in the body card and the article', () => {
    expect(cards.body.note).toContain('BMW 325i (E30), 1986');
    expect(cards.body.rows.find(([k]) => k.startsWith('Моменти інерції'))![1]).toContain('(оцінка)');
    expect(carArticleHtml(car, NO_PAGES)).toContain('BMW 325i (E30), 1986');
    expect(cards['rear-suspension'].kind).toBe('косі важелі');
  });
});

describe('the oil card', () => {
  // A dry sump's pressure pump draws from a tank or a deaeration chamber, not through a pickup in the pan under the crank.
  it.each(OVERVIEW_CARS)('%s: says where the pump takes the oil from for its own sump', (id) => {
    const car = carById(id)!;
    const assembly = new CarAssembly(carInputs(id));
    const text = systemCards(car, assembly).oil.text;
    const sump = systemsOf(assembly.engine.spec).sump;
    if (sump === 'wet' || sump === 'baffled') expect(text, id).toContain('забірник');
    else expect(text, id).toContain('насос тиску');
  });
});
