// The articles of the types of tyre and «What is written on a tyre» (src/ui/tyres/type-article.ts, type-facts.ts,
// marks-article.ts): one for every page, no figure that a test did not publish, and marks the site's own decoder reads.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EU_LABEL, MARKED_TYRE } from '../src/data/tyre-marks.ts';
import { TYRE_TESTS } from '../src/data/tyre-tests.ts';
import { TYRE_PAGES } from '../src/data/tyres.ts';
import { Metres, Millimetres } from '../src/shared/units.ts';
import { evenSided } from '../src/tyres/alone.ts';
import { ROLLING_RESISTANCE, TYRE_TYPES } from '../src/tyres/types.ts';
import { ROAD_SURFACE_IDS } from '../src/vehicle/surface.ts';
import { tyreAt } from '../src/vehicle/tyre.ts';
import { camberNumbers, toeNumbers } from '../src/vehicle/tyre-curves.ts';
import { decodeSidewall } from '../src/vehicle/tyre-sidewall.ts';
import { TYRE_IDS } from '../src/vehicle/vehicle.ts';
import { treadGlyph } from '../src/ui/tyres/glyph.ts';
import { alignmentHtml, ALIGNMENT_LOAD } from '../src/ui/tyres/alignment-article.ts';
import { codeParts, marksHtml, serviceWords, sidewallSvg, sizeWords } from '../src/ui/tyres/marks-article.ts';
import { bestOverWorst, spreadOf, typeArticleHtml, withinSpread } from '../src/ui/tyres/type-article.ts';
import { TYPE_FACTS } from '../src/ui/tyres/type-facts.ts';
import { TYPE_SCENES } from '../src/ui/tyres/type-scenes.ts';
import { reachable } from './import-graph.ts';

/** The numbers of a text as the page writes them, without their signs: a minus says 'less' in words here. */
const numbersIn = (text: string): number[] => [...text.replace(/<[^>]*>/g, ' ').replace(/(\d)[\u00a0\u202f](?=\d{3})/g, '$1').matchAll(/\d+(?:,\d+)?/g)].map((m) => Number(m[0].replace(',', '.')));
/** Every number a row holds, wherever in it, without its sign. */
function numbersOf(row: unknown): number[] {
  if (typeof row === 'number') return [Math.abs(row)];
  return row && typeof row === 'object' ? Object.values(row).flatMap(numbersOf) : [];
}

describe('the types’ pages', () => {
  it('are eleven, each with a scene the site has, a tread and an article', () => {
    expect(TYRE_PAGES.map((page) => page.id)).toEqual([...TYRE_IDS]);
    expect(TYRE_PAGES).toHaveLength(11);
    const scenes = new Set(TYPE_SCENES.map((scene) => scene.id));
    for (const { id, scenes: own } of TYRE_PAGES) {
      expect(own.length, id).toBeGreaterThan(0);
      for (const scene of own) expect(scenes.has(scene), `${id} ${scene}`).toBe(true);
      expect(treadGlyph(id), id).not.toMatch(/NaN|undefined/);
      const html = typeArticleHtml(id);
      expect(html, id).not.toMatch(/NaN|undefined|\{\w+\}/);
      for (const heading of ['Де виграє', 'Де програє', 'Що виміряно', 'Наскільки марки розходяться']) expect(html, `${id}: ${heading}`).toContain(heading);
    }
  });

  it('say nothing measured that a test which was read did not publish', () => {
    for (const id of TYRE_IDS) {
      for (const fact of TYPE_FACTS[id]) {
        const rows = fact.tests.map((test) => TYRE_TESTS.find((row) => row.id === test)!);
        for (const row of rows) expect(row?.status, `${id}: ${fact.tests.join()}`).toBe('measured');
        // One link stands behind the sentence, and its first test is about this very type.
        expect(new Set(rows.map((row) => row.source)).size, id).toBe(1);
        expect(rows[0]!.type).toBe(id);
        const published = rows.flatMap((row) => numbersOf({ figure: row.figure, road: row.road }));
        const said = numbersIn(fact.text());
        expect(said.length, fact.text()).toBeGreaterThan(0);
        for (const n of said) expect(published.some((p) => Math.abs(p - n) < 0.051), `${id}: ${n} in «${fact.text()}»`).toBe(true);
      }
    }
  });

  it('name the speed of every stop they quote', () => {
    for (const id of TYRE_IDS) for (const fact of TYPE_FACTS[id]) for (const test of fact.tests) {
      const { figure } = TYRE_TESTS.find((row) => row.id === test)!;
      if ('fromKmh' in figure) expect(fact.text(), test).toMatch(new RegExp(`(^|\\D)${figure.fromKmh} км/год`));
    }
  });

  it('quote two or three tests, or say why there are fewer', () => {
    for (const id of TYRE_IDS) {
      const facts = TYPE_FACTS[id].length;
      expect(facts, id).toBeLessThanOrEqual(3);
      const html = typeArticleHtml(id);
      expect(html.includes('Жодного відкритого тесту'), id).toBe(facts === 0);
      expect(html.includes('Інших тестів цього типу'), id).toBe(facts === 1);
      // A type with a test of its own that is not told of would be a figure kept from the visitor by an oversight.
      if (facts === 0) expect(TYRE_TESTS.filter((row) => row.type === id && row.status === 'measured')).toEqual([]);
    }
  });

  it('have no figure in their own words but the grade the 200TW is named after and the racing wet’s, called an estimate', () => {
    for (const id of TYRE_IDS) {
      const words = typeArticleHtml(id).split('<h3>Що виміряно</h3>')[0]!.replace(/<a .*?<\/a>/g, '');
      expect(numbersIn(words), id).toEqual(id === 'track200' ? [200, 100] : id === 'slick' ? [TYRE_TYPES.rain.wet.mu.value] : []);
    }
    expect(typeArticleHtml('slick')).toMatch(/дощові.*оцінка/);
    expect(TYRE_TYPES.rain.wet.mu.status).toBe('estimate');
  });

  it('tell the spread of the brands from the model’s own band', () => {
    for (const id of TYRE_IDS) for (const surface of ROAD_SURFACE_IDS) {
      const { mu, band } = spreadOf(id, surface);
      expect(mu.value, `${id} ${surface}`).toBeGreaterThan(0);
      expect(band.value).toBeGreaterThan(0);
      expect(band.value).toBeLessThan(0.3);
      // The VTI measured ice at 0 and at −14 °C; the friction at −5 °C lies on a line drawn between.
      if (surface === 'ice') expect(mu.status, id).toBe('estimate');
    }
    // ±12 % is 1.12 against 0.88.
    expect(bestOverWorst(0.12)).toBeCloseTo(27.27, 2);
  });

  it('call the brand as weighty as the type only where the tests’ stops overlap', () => {
    // From 80 km/h in the wet the winter tyres of one test took 33.5 to 51.4 m, and the summer one stops in 37.6 m.
    expect(withinSpread('winter')).toContain('touring');
    // Twenty street tyres of one size took 28.4 to 45.1 m, and the semi-slicks 38 to 43 m stand among them, but not the other way round.
    expect(withinSpread('street')).toContain('semi');
    expect(withinSpread('semi')).not.toContain('street');
    // Of these nobody measured the spread in the wet.
    for (const id of ['slick', 'classic'] as const) {
      expect(withinSpread(id), id).toEqual([]);
      expect(typeArticleHtml(id), id).not.toContain('вибір марки');
    }
  });
});

describe('«Is there any point to camber and toe»', () => {
  it('stands under every type with the type’s own numbers', () => {
    for (const id of TYRE_IDS) {
      const html = alignmentHtml(id);
      expect(html, id).not.toMatch(/NaN|undefined|\{\w+\}/);
      const said = numbersIn(html);
      const { set } = evenSided(tyreAt(id, ALIGNMENT_LOAD));
      const { slipPerCamber, gainPct, lossPct } = camberNumbers(set, ALIGNMENT_LOAD, 2);
      const drags = [1, 5, 10].map((mm) => toeNumbers(set, ALIGNMENT_LOAD, Millimetres(mm), Metres(0.653)).dragN);
      for (const n of [slipPerCamber, gainPct, -lossPct, ...drags]) expect(said.some((v) => Math.abs(v - n) < 0.051), `${id} ${n}`).toBe(true);
      // The signs it leans on: a lean into the force helps, one away from it costs, and the drag goes with the square of the toe.
      expect(gainPct, id).toBeGreaterThan(0);
      expect(lossPct, id).toBeLessThan(0);
      expect(drags[2]! / drags[1]!, id).toBeCloseTo(4, 0);
    }
  });

  it('calls its own numbers a calculation and links what it quotes', () => {
    const html = alignmentHtml('street');
    expect(html).toContain('Це наш розрахунок');
    expect(html).toContain('(оцінка)');
    expect([...html.matchAll(/<a href="(https:[^"]+)"/g)].map((m) => new URL(m[1]!).hostname)).toEqual(['research.chalmers.se', 'www.fast.kit.edu', 'saemobilus.sae.org', 'www.volvogroup.com']);
  });
});

describe('«What is written on a tyre»', () => {
  it('reads its own example, whose every mark stands on the drawing and in the list', () => {
    const read = decodeSidewall(MARKED_TYRE.code)!;
    expect(sizeWords(read)).toContain('129 мм');
    // 19 inches of 25.4 mm.
    expect(sizeWords(read)).toContain('19″, тобто 483 мм');
    expect(serviceWords(read)).toMatch(/925 кг.*до 240/);
    const svg = sidewallSvg(MARKED_TYRE.code);
    const drawn = new Set([...svg.matchAll(/data-mark="(\w+)"/g)].map((m) => m[1]));
    const told = [...marksHtml().matchAll(/<details[^>]*data-mark="(\w+)"/g)].map((m) => m[1]);
    expect(new Set(told)).toEqual(drawn);
    expect(told).toHaveLength(7);
    expect(svg).toContain('2325');
  });

  it('parts any code the decoder takes where its size ends', () => {
    expect(codeParts('235/55 R19 105V XL')).toEqual(['235/55 R19', '105V XL']);
    expect(codeParts('245/35 zr20 (95y) xl n1')).toEqual(['245/35 ZR20', '(95Y) XL N1']);
    expect(codeParts('165 R13')).toEqual(['165 R13', '']);
    expect(codeParts('205/55R16(91V)')).toEqual(['205/55R16', '(91V)']);
    expect(codeParts('195/70R15C104/102R')).toEqual(['195/70R15C', '104/102R']);
    expect(codeParts('175/70-13 82S')).toEqual(['175/70-13', '82S']);
    expect(codeParts('195/65R15 91H')).toEqual(['195/65R15', '91H']);
    expect(sidewallSvg('165 R13')).not.toContain('data-mark="service"');
    // What a visitor types never becomes markup.
    expect(sidewallSvg('<b>')).not.toContain('<b>');
  });

  it('has the label’s classes meeting without a gap, and the model’s rolling resistance inside its class', () => {
    const [worst, best] = [EU_LABEL.at(-1)!, EU_LABEL[0]!];
    expect([best.rolling[0], best.wetGrip[1], worst.rolling[1], worst.wetGrip[0]]).toEqual([null, null, null, null]);
    EU_LABEL.slice(1).forEach((row, i) => {
      const before = EU_LABEL[i]!;
      expect(row.rolling[0]! - before.rolling[1]!, row.id).toBeCloseTo(0.1, 9);
      expect(before.wetGrip[0]! - row.wetGrip[1]!, row.id).toBeCloseTo(0.01, 9);
    });
    for (const { id, rolling: [from, to] } of EU_LABEL) {
      expect(1000 * ROLLING_RESISTANCE[id], id).toBeGreaterThanOrEqual(from ?? 0);
      expect(1000 * ROLLING_RESISTANCE[id], id).toBeLessThanOrEqual(to ?? Infinity);
    }
  });

  it('names no brand of tyre on the drawing, in either language', () => {
    const brands = /michelin|pirelli|continental|goodyear|bridgestone|nokian|yokohama|toyo|dunlop|hankook|falken|rosava|росава/i;
    expect(marksHtml() + sidewallSvg(MARKED_TYRE.code)).not.toMatch(brands);
    expect(readFileSync('src/i18n/en/tyres-types.ts', 'utf8')).not.toMatch(brands);
  });
});

it('the table’s sketches bring no Three.js along', () => {
  expect([...reachable('src/ui/tyres/catalogue.ts').keys()].filter((file) => /\/scene\/(?!tyres\/tread-data)/.test(file))).toEqual([]);
});
