// A percentage put together in code: percentText() of src/i18n/units.ts writes it as the page's language does (Ukrainian
// with a space that never breaks, English without). A sign written into a template is right in one language only. CSS
// writes percentages of its own; where the code around does not show that it is CSS, they are counted per file below,
// and the counts only go down.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { percentText, withUnit } from '../src/i18n/units.ts';

/** Places of a mark along its bar (CSS) and a message for the developer: lower a count when a file loses one. */
const ALLOWED: Record<string, number> = {
  'src/drivetrain/awd.ts': 1,
  'src/home/home-art.ts': 1,
  'src/ui/brakes/abs-labels.ts': 1,
  'src/ui/brakes/abs-strip.ts': 1,
  'src/ui/brakes/heat-scene.ts': 1,
  'src/ui/brakes/regen-notes.ts': 1,
  'src/ui/car/centre-dash.ts': 1,
  'src/ui/cylinder/cylinder-page.ts': 1,
  'src/ui/designer/controls.ts': 1,
  'src/ui/drivetrains/layout/corner-scene.ts': 1,
  'src/ui/drivetrains/layout/split-scene.ts': 1,
  'src/ui/how/road-controls.ts': 1,
  'src/ui/tyres/attack-gauges.ts': 1,
};

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
  });

/** What stands before a hole of a template that is a length or a place in CSS. */
const CSS_BEFORE = /(?:(?:width|height|left|right|top|bottom|--[\w-]+)\s*:\s*|(?:translate[XY]?|max|min|calc)\([^()]*(?:\([^()]*\)[^()]*)*|\.style\.\w+ = [^;]*|setProperty\([^;]*)$/;

/** Where the hole opened at `at` closes. */
function holeEnd(code: string, at: number): number {
  let depth = 0;
  for (let i = at; i < code.length; i++) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}' && --depth === 0) return i;
  }
  return code.length;
}

/** Per cent signs written after a hole of a template, or added to a string, outside CSS. */
export function literalPercents(source: string): string[] {
  const code = source.replace(/^\s*(?:\/\/|\/?\*).*$/gm, '');
  const found = [...code.matchAll(/\+ ['"`][ \u00a0]?%/g)].map((m) => m[0]);
  for (const { index } of code.matchAll(/\$\{/g)) {
    const end = holeEnd(code, index + 1);
    if (!/^[ \u00a0]?%/.test(code.slice(end + 1, end + 3))) continue;
    const line = code.slice(code.lastIndexOf('\n', index) + 1, index);
    if (!CSS_BEFORE.test(line)) found.push(code.slice(index, end + 3));
  }
  return found;
}

describe('a percentage in the page\'s language', () => {
  const counts = Object.fromEntries(files('src').filter((f) => !f.startsWith('src/i18n/')).map((f) => [f, literalPercents(readFileSync(f, 'utf8'))] as const).filter(([, found]) => found.length));

  it('is never written with a sign of its own', () => {
    const over = Object.entries(counts).filter(([file, found]) => found.length > (ALLOWED[file] ?? 0));
    expect(over, 'write it with percentText(n) of src/i18n/units.ts, or as t(\'{n} %\', { n })').toEqual([]);
  });

  it('keeps no allowance a file no longer needs', () => {
    expect(Object.entries(ALLOWED).filter(([file, n]) => (counts[file]?.length ?? 0) < n)).toEqual([]);
  });

  it('is told from a length in CSS and from a text with a sign of its own', () => {
    expect(literalPercents('`<b>${num(share)} %</b>`')).toHaveLength(1);
    expect(literalPercents('`${a ? `${b}` : c}%`')).toHaveLength(1);
    expect(literalPercents('num(share) + \'%\'')).toHaveLength(1);
    expect(literalPercents('`<i style="width:${share}%"></i>`')).toEqual([]);
    expect(literalPercents('bar.style.left = `${share}%`;')).toEqual([]);
    expect(literalPercents('t(\'{n} %\', { n })')).toEqual([]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('has a space that never breaks in Ukrainian and none in English', async () => {
    expect(percentText(40)).toBe('40\u00a0%');
    expect(withUnit('3', '%')).toBe('3\u00a0%');
    vi.stubGlobal('location', { search: '?lang=en' });
    vi.resetModules();
    const english = await import('../src/i18n/units.ts');
    expect(english.percentText(40)).toBe('40%');
    expect(english.withUnit('3', '%')).toBe('3%');
  });

  it('stands beside units that follow a space or the number itself', () => {
    expect([withUnit('3', '°'), withUnit('3', '″'), withUnit('3', '×'), withUnit('3', '°C'), withUnit('3', 'мм'), withUnit('3', ''), withUnit('3', undefined)]).toEqual(['3°', '3″', '3×', '3 °C', '3 мм', '3', '3']);
  });
});
