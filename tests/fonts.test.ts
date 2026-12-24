// The site's fonts (src/shell/fonts.css, written by scripts/fonts.py) hold the characters of the site's own text. One
// they lack comes from the whole source file, 24 to 50 kB a weight for a single letter, so text that grows a new
// character asks for the script to run again.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { filesUnder, ROOT } from './import-graph.ts';

const css = readFileSync(join(ROOT, 'src/shell/fonts.css'), 'utf8');
const faces = [...css.matchAll(/@font-face \{([^}]*)\}/g)].map(([, body]) => {
  const of = (name: string): string => body!.match(new RegExp(`${name}: ([^;]+);`))![1]!;
  return {
    family: of('font-family').replaceAll("'", ''),
    weight: of('font-weight'),
    src: of('src'),
    ranges: of('unicode-range').split(',').map((part) => part.slice(2).split('-').map((hex) => parseInt(hex, 16))),
  };
});
type Face = (typeof faces)[number];
const has = (face: Face, code: number): boolean => face.ranges.some(([from, to]) => code >= from! && code <= (to ?? from!));
const own = faces.filter((f) => f.src.includes("url('./fonts/"));
const whole = faces.filter((f) => f.src.includes("url('@fontsource/"));

describe('the fonts', () => {
  it('hold every character of the site’s text, so that a page never fetches a whole source file for one', () => {
    const used = new Map<number, string>();
    for (const file of filesUnder('src')) {
      const code = readFileSync(join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const line of code.split('\n')) if (!line.trimStart().startsWith('//')) for (const c of line) if (c.codePointAt(0)! >= 0x20) used.set(c.codePointAt(0)!, file);
    }
    const missing = [...used].filter(([code]) => whole.some((f) => has(f, code))).map(([code, file]) => `${String.fromCodePoint(code)} (${file})`);
    expect(missing, 'run python3 scripts/fonts.py').toEqual([]);
  });

  it('have both alphabets in every weight the styles ask for', () => {
    expect([...new Set(own.map((f) => `${f.family} ${f.weight}`))]).toEqual(['Fira Sans 400', 'Fira Sans 500', 'Fira Sans 600', 'Fira Sans Extra Condensed 600', 'Fira Sans Extra Condensed 700', 'Fira Sans Extra Condensed 800']);
    const letters = 'АаБбВвГгҐґДдЕеЄєЖжЗзИиІіЇїЙйКкЛлМмНнОоПпРрСсТтУуФфХхЦцЧчШшЩщЬьЮюЯя’«»—–№ABCXYZabcxyz0123456789.,:;()%°×·−';
    for (const name of new Set(own.map((f) => `${f.family} ${f.weight}`))) {
      const mine = own.filter((f) => `${f.family} ${f.weight}` === name);
      expect(Array.from(letters).filter((c) => !mine.some((f) => has(f, c.codePointAt(0)!))), name).toEqual([]);
    }
  });

  it('are shown when they come, over a system font of the same width until then', () => {
    for (const face of css.matchAll(/@font-face \{([^}]*url\([^}]*)\}/g)) expect(face[1]).toContain('font-display: swap');
    const base = readFileSync(join(ROOT, 'src/shell/base.css'), 'utf8');
    for (const face of faces.filter((f) => f.src.startsWith('local('))) expect(base).toContain(`'${face.family}'`);
  });

  it('are small', () => {
    const bytes = own.filter((f) => f.weight === '400').map((f) => readFileSync(join(ROOT, 'src/shell', f.src.match(/'\.\/(.*?)'/)![1]!)).length);
    expect(bytes.reduce((a, b) => a + b, 0)).toBeLessThan(20_000);
  });
});
